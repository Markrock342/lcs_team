import { parseGitHubRepository } from "@/lib/github-url";
import { queryNeon } from "@/lib/neon/server";

const GITHUB_API = "https://api.github.com";
const GITHUB_API_VERSION = "2026-03-10";
const MAX_SOURCE_BYTES = 320_000;

const BLOCKED_PATH_PATTERNS = [
  /(^|\/)\.env(?:\.|$)/i,
  /(^|\/)(?:secrets?|credentials?)(?:\.|\/|$)/i,
  /(^|\/)id_(?:rsa|dsa|ecdsa|ed25519)(?:\.|$)/i,
  /\.(?:pem|key|p12|pfx|jks|keystore)$/i,
  /(^|\/)\.npmrc$/i,
  /(^|\/)\.netrc$/i,
];

const BINARY_EXTENSIONS = new Set([
  "7z", "avi", "bin", "bmp", "class", "dmg", "doc", "docx", "eot", "exe",
  "gif", "gz", "ico", "jpeg", "jpg", "mov", "mp3", "mp4", "otf", "pdf",
  "png", "ppt", "pptx", "rar", "so", "tar", "ttf", "wav", "webm", "webp",
  "woff", "woff2", "xls", "xlsx", "zip",
]);

export type WorkspaceRepository = {
  fullName: string;
  url: string;
  clientId: string | null;
  clientName: string;
  status: string | null;
};

export type GitHubTreeItem = {
  path: string;
  mode: string;
  type: "blob" | "tree" | "commit";
  sha: string;
  size?: number;
  url: string;
};

type GitHubErrorPayload = { message?: string };

function githubToken() {
  return process.env.GITHUB_READ_TOKEN?.trim() || process.env.GITHUB_TOKEN?.trim() || "";
}

export function isProtectedRepositoryPath(path: string) {
  const normalized = path.replace(/^\/+/, "");
  return !normalized || normalized.includes("..") || BLOCKED_PATH_PATTERNS.some((pattern) => pattern.test(normalized));
}

export function isReadableSourcePath(path: string) {
  if (isProtectedRepositoryPath(path)) return false;
  const extension = path.split(".").pop()?.toLowerCase() ?? "";
  return !BINARY_EXTENSIONS.has(extension);
}

function repositoryFromEnv(): WorkspaceRepository[] {
  return (process.env.GITHUB_DEFAULT_REPOSITORIES ?? "")
    .split(",")
    .map((entry) => parseGitHubRepository(entry))
    .filter((entry): entry is string => Boolean(entry))
    .map((fullName) => ({
      fullName,
      url: `https://github.com/${fullName}`,
      clientId: null,
      clientName: fullName,
      status: "internal",
    }));
}

export async function listWorkspaceRepositories(): Promise<WorkspaceRepository[]> {
  const { rows } = await queryNeon<{
    id: string;
    name: string;
    repo_url: string;
    status: string | null;
  }>(`
    SELECT id, name, repo_url, status
    FROM public.clients
    WHERE repo_url IS NOT NULL AND btrim(repo_url) <> ''
    ORDER BY CASE WHEN status = 'active' THEN 0 ELSE 1 END, name
  `);

  const all = [
    ...repositoryFromEnv(),
    ...rows.flatMap((row) => {
      const fullName = parseGitHubRepository(row.repo_url);
      return fullName
        ? [{ fullName, url: `https://github.com/${fullName}`, clientId: row.id, clientName: row.name, status: row.status }]
        : [];
    }),
  ];

  return [...new Map(all.map((repository) => [repository.fullName.toLowerCase(), repository])).values()];
}

export async function requireWorkspaceRepository(fullName: string) {
  const normalized = parseGitHubRepository(fullName);
  if (!normalized) throw new GitHubWorkspaceError("Repository ไม่ถูกต้อง", 400);
  const repositories = await listWorkspaceRepositories();
  const repository = repositories.find((item) => item.fullName.toLowerCase() === normalized.toLowerCase());
  if (!repository) throw new GitHubWorkspaceError("Repository นี้ยังไม่ได้เชื่อมกับโปรเจกต์ในระบบ", 404);
  return repository;
}

export class GitHubWorkspaceError extends Error {
  status: number;
  /** วิธีแก้สำหรับแอดมิน ไม่ส่งให้คนอื่น */
  hint: string | null;
  constructor(message: string, status = 500, hint: string | null = null) {
    super(message);
    this.status = status;
    this.hint = hint;
  }
}

const CACHE_MS = 60_000;
const CACHE_MAX = 200;
/** คำตอบล่าสุดจาก GitHub ทุกคนใช้ token เดียวกัน และทุกทางเข้าตรวจสิทธิ์ก่อนถึงตรงนี้ */
const cache = new Map<string, { at: number; value: Promise<unknown> }>();

/** จำผล 60 วินาที คำขอที่ซ้อนกันใช้คำตอบเดียวกัน ผลที่ล้มไม่ถูกจำ */
function githubRequest<T>(path: string, fresh = false): Promise<T> {
  const saved = cache.get(path);
  if (!fresh && saved && Date.now() - saved.at < CACHE_MS) return saved.value as Promise<T>;
  const value = requestGitHub<T>(path);
  cache.delete(path);
  cache.set(path, { at: Date.now(), value });
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  value.catch(() => { if (cache.get(path)?.value === value) cache.delete(path); });
  return value;
}

async function requestGitHub<T>(path: string): Promise<T> {
  const token = githubToken();
  const response = await fetch(`${GITHUB_API}${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": GITHUB_API_VERSION,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    cache: "no-store",
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as GitHubErrorPayload;
    const limited = response.status === 429 || (response.status === 403 && response.headers.get("x-ratelimit-remaining") === "0");
    if (limited) throw new GitHubWorkspaceError("เรียก GitHub ถี่เกินไป รอสักครู่แล้วลองอีกครั้ง", 503, token ? null : "ตั้งค่า GITHUB_READ_TOKEN เพื่อเพิ่มโควตา");
    if (response.status === 404) {
      if (path.includes("/contents/")) throw new GitHubWorkspaceError("ไม่พบไฟล์นี้ อาจถูกย้ายหรือลบไปแล้ว", 404);
      throw new GitHubWorkspaceError("เปิด repository นี้ไม่ได้ ลิงก์อาจผิดหรือระบบยังไม่มีสิทธิ์อ่าน", 404, token ? "ตรวจลิงก์ และให้ token มีสิทธิ์ Contents: read กับ repository นี้" : "ถ้าเป็น repository ส่วนตัว ให้ตั้งค่า GITHUB_READ_TOKEN");
    }
    if (response.status === 409) throw new GitHubWorkspaceError("Repository นี้ยังไม่มีโค้ด", 404);
    if (response.status === 401 || response.status === 403) {
      // ไม่ส่ง 401/403 ต่อ เพราะหน้าเว็บจะเข้าใจว่าผู้ใช้หลุดจากระบบ
      throw new GitHubWorkspaceError("ระบบยังไม่มีสิทธิ์อ่าน GitHub แจ้งแอดมินให้ตรวจการเชื่อมต่อ", 502, "GITHUB_READ_TOKEN หมดอายุหรือไม่มีสิทธิ์อ่าน");
    }
    console.error("[github]", response.status, payload.message);
    throw new GitHubWorkspaceError("GitHub ไม่ตอบกลับ ลองอีกครั้ง", 502);
  }
  return (await response.json()) as T;
}

type GitHubCommit = {
  sha: string;
  html_url: string;
  commit: { message: string; author: { name: string; date: string } | null };
  author: { login: string; avatar_url: string } | null;
};
type GitHubPull = {
  number: number;
  title: string;
  html_url: string;
  draft: boolean;
  updated_at: string;
  user: { login: string; avatar_url: string } | null;
};

const encodeRepo = (fullName: string) => fullName.split("/").map(encodeURIComponent).join("/");
const ACTIVITY_REPOSITORIES = 12;

export type RepositoryActivity = {
  project: WorkspaceRepository;
  commits: { sha: string; title: string; author: string; at: string | null; url: string }[];
  pulls: { number: number; title: string; author: string; at: string; url: string; draft: boolean }[];
  error: string | null;
  hint: string | null;
};

/** ความเคลื่อนไหวล่าสุดของทุก repository ตัวที่อ่านไม่ได้บอกเหตุผลโดยไม่ทำให้ตัวอื่นหาย */
export async function getRepositoriesActivity(fresh = false): Promise<{ activity: RepositoryActivity[]; more: number }> {
  const all = await listWorkspaceRepositories();
  const activity = await Promise.all(all.slice(0, ACTIVITY_REPOSITORIES).map(async (project): Promise<RepositoryActivity> => {
    const repo = encodeRepo(project.fullName);
    try {
      const [commits, pulls] = await Promise.all([
        githubRequest<GitHubCommit[]>(`/repos/${repo}/commits?per_page=5`, fresh),
        githubRequest<GitHubPull[]>(`/repos/${repo}/pulls?state=open&sort=updated&direction=desc&per_page=8`, fresh),
      ]);
      return {
        project,
        commits: commits.map((item) => ({ sha: item.sha, title: item.commit.message.split("\n")[0], author: item.author?.login ?? item.commit.author?.name ?? "ไม่ทราบชื่อ", at: item.commit.author?.date ?? null, url: item.html_url })),
        pulls: pulls.map((item) => ({ number: item.number, title: item.title, author: item.user?.login ?? "ไม่ทราบชื่อ", at: item.updated_at, url: item.html_url, draft: item.draft })),
        error: null,
        hint: null,
      };
    } catch (error) {
      const known = error instanceof GitHubWorkspaceError;
      if (!known) console.error("[github/activity]", error);
      return { project, commits: [], pulls: [], error: known ? error.message : "โหลดความเคลื่อนไหวไม่สำเร็จ ลองอีกครั้ง", hint: known ? error.hint : null };
    }
  }));
  const latest = (item: RepositoryActivity) => [item.commits[0]?.at ?? "", item.pulls[0]?.at ?? ""].sort()[1];
  activity.sort((a, b) => latest(b).localeCompare(latest(a)));
  return { activity, more: Math.max(0, all.length - ACTIVITY_REPOSITORIES) };
}

export async function getRepositoryWorkspace(fullName: string, fresh = false) {
  const allowed = await requireWorkspaceRepository(fullName);
  const encodedRepo = encodeRepo(allowed.fullName);
  const repository = await githubRequest<{
    full_name: string;
    description: string | null;
    default_branch: string;
    private: boolean;
    html_url: string;
    language: string | null;
    updated_at: string;
    open_issues_count: number;
    owner: { login: string; avatar_url: string };
  }>(`/repos/${encodedRepo}`, fresh);

  const branch = repository.default_branch;
  const [treeResult, commits, pulls] = await Promise.all([
    githubRequest<{ sha: string; truncated: boolean; tree: GitHubTreeItem[] }>(
      `/repos/${encodedRepo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
      fresh,
    ),
    githubRequest<GitHubCommit[]>(`/repos/${encodedRepo}/commits?sha=${encodeURIComponent(branch)}&per_page=10`, fresh),
    githubRequest<GitHubPull[]>(`/repos/${encodedRepo}/pulls?state=open&sort=updated&direction=desc&per_page=8`, fresh),
  ]);

  return {
    repository,
    project: allowed,
    branch,
    truncated: treeResult.truncated,
    tree: treeResult.tree.filter(
      (item) => item.type === "tree" || (item.type === "blob" && isReadableSourcePath(item.path)),
    ),
    commits,
    pulls,
    tokenConfigured: Boolean(githubToken()),
  };
}

export async function getRepositoryFile(fullName: string, path: string, ref?: string | null) {
  const allowed = await requireWorkspaceRepository(fullName);
  const normalizedPath = path.replace(/^\/+/, "");
  if (!isReadableSourcePath(normalizedPath)) {
    throw new GitHubWorkspaceError("ไฟล์นี้เปิดไม่ได้ เพราะอาจมีรหัสลับหรือไม่ใช่ไฟล์ข้อความ", 422);
  }

  const encodedRepo = encodeRepo(allowed.fullName);
  const encodedPath = normalizedPath.split("/").map(encodeURIComponent).join("/");
  const query = ref ? `?ref=${encodeURIComponent(ref)}` : "";
  const file = await githubRequest<{
    type: string;
    name: string;
    path: string;
    sha: string;
    size: number;
    encoding: string;
    content: string;
    html_url: string;
  }>(`/repos/${encodedRepo}/contents/${encodedPath}${query}`);

  if (file.type !== "file") throw new GitHubWorkspaceError("รายการนี้ไม่ใช่ไฟล์", 400);
  if (file.size > MAX_SOURCE_BYTES) {
    throw new GitHubWorkspaceError("ไฟล์ใหญ่เกิน 320 KB เปิดดูบน GitHub แทน", 413);
  }
  if (file.encoding !== "base64") throw new GitHubWorkspaceError("ไฟล์นี้ไม่ใช่ไฟล์ข้อความ เปิดดูบน GitHub แทน", 422);

  const content = Buffer.from(file.content.replace(/\n/g, ""), "base64").toString("utf8");
  if (content.includes("\u0000")) throw new GitHubWorkspaceError("ไฟล์นี้ไม่ใช่ไฟล์ข้อความ เปิดดูบน GitHub แทน", 415);

  return { ...file, content, repository: allowed.fullName, ref: ref || null };
}
