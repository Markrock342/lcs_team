import { parseGitHubRepository } from "@/lib/github-url";

export class ClientInputError extends Error {}

const STATUSES = ["lead", "active", "completed", "paused"];
const PROJECT_TYPES = ["mobile_app", "web_app", "website", "system", "design", "maintenance", "consulting", "other"];
const TEXT: Record<string, { label: string; max: number }> = {
  contact_name: { label: "ชื่อผู้ติดต่อ", max: 200 },
  contact_phone: { label: "เบอร์โทร", max: 100 },
  contact_email: { label: "อีเมล", max: 320 },
  company: { label: "ชื่อลูกค้า", max: 200 },
  description: { label: "รายละเอียด", max: 20_000 },
  notes: { label: "หมายเหตุ", max: 20_000 },
};
const LINKS: Record<string, string> = {
  image_url: "ภาพปก", repo_url: "Repository", supabase_url: "Supabase", figma_url: "Figma",
  staging_url: "Staging", production_url: "Production", docs_url: "เอกสาร", drive_url: "Google Drive",
};

export const CLIENT_FIELDS = ["name", "project_type", "status", "budget", ...Object.keys(TEXT), ...Object.keys(LINKS)];
export type ClientValues = Record<string, string | number | null>;

/** ลิงก์ที่จะกลายเป็นปุ่มบนหน้าจอและพอร์ทัล รับเฉพาะ http(s) */
export function webLink(value: unknown, label: string): string | null {
  if (value === undefined || value === null || value === "") return null;
  const wrong = new ClientInputError(`ลิงก์ ${label} ไม่ถูกต้อง`);
  if (typeof value !== "string" || value.length > 2_000) throw wrong;
  const text = value.trim();
  if (!text) return null;
  const full = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  let url: URL;
  try { url = new URL(full); } catch { throw wrong; }
  if (!["https:", "http:"].includes(url.protocol) || !(url.hostname.includes(".") || url.hostname === "localhost")) throw wrong;
  return full;
}

function repository(value: unknown): string | null {
  if (value === undefined || value === null || (typeof value === "string" && !value.trim())) return null;
  const name = typeof value === "string" && value.length <= 2_000 ? parseGitHubRepository(value) : null;
  if (!name) throw new ClientInputError("ลิงก์ Repository ต้องเป็นของ GitHub เช่น https://github.com/ทีม/โปรเจกต์");
  return `https://github.com/${name}`;
}

function parseField(field: string, value: unknown): string | number | null {
  if (field === "name") {
    const name = typeof value === "string" ? value.trim() : "";
    if (!name || name.length > 200) throw new ClientInputError("ใส่ชื่อโปรเจกต์ไม่เกิน 200 ตัวอักษร");
    return name;
  }
  if (field === "project_type" || field === "status") {
    if (!(field === "status" ? STATUSES : PROJECT_TYPES).includes(value as string)) throw new ClientInputError(field === "status" ? "สถานะโปรเจกต์ไม่ถูกต้อง" : "ประเภทงานไม่ถูกต้อง");
    return value as string;
  }
  if (field === "budget") {
    if (value === undefined || value === null || value === "") return null;
    const budget = typeof value === "number" ? value : Number(String(value).replaceAll(",", ""));
    if (!Number.isFinite(budget) || budget < 0 || budget > 9_999_999_999) throw new ClientInputError("งบประมาณไม่ถูกต้อง");
    return budget;
  }
  if (field === "repo_url") return repository(value);
  if (field in LINKS) return webLink(value, LINKS[field]);
  const { label, max } = TEXT[field];
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > max) throw new ClientInputError(`${label}ไม่ถูกต้อง`);
  return value.trim() || null;
}

export function parseNewClient(body: Record<string, unknown>): ClientValues {
  const filled = { project_type: "other", status: "lead", ...body };
  return Object.fromEntries(CLIENT_FIELDS.map((field) => [field, parseField(field, filled[field as keyof typeof filled])]));
}

/** เฉพาะช่องที่ส่งมา ช่องอื่นไม่ถูกแตะ */
export function parseClientChanges(body: Record<string, unknown>): ClientValues {
  const changes = Object.fromEntries(CLIENT_FIELDS.filter((field) => body[field] !== undefined).map((field) => [field, parseField(field, body[field])]));
  if (!Object.keys(changes).length) throw new ClientInputError("ไม่มีข้อมูลที่จะแก้");
  return changes;
}

const same = (a: unknown, b: unknown) => String(a ?? "").trim() === String(b ?? "").trim();

/** มีคนแก้ช่องเดียวกันไปก่อนหรือไม่ เทียบกับค่าที่ผู้ใช้เห็นตอนเริ่มแก้ */
export function clientChangedByOther(current: Record<string, unknown>, changes: ClientValues, expected: unknown): boolean {
  if (!expected || typeof expected !== "object") return false;
  const seen = expected as Record<string, unknown>;
  return Object.keys(changes).some((field) => {
    if (!(field in seen) || same(current[field], changes[field])) return false;
    return field === "budget" ? Number(current[field] ?? 0) !== Number(seen[field] || 0) : !same(current[field], seen[field]);
  });
}
