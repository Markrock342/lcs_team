import type { RepositoryActivity } from "@/lib/github";
import { thaiDay } from "@/lib/thai-date";

type Repo = RepositoryActivity["project"];
export type CommitItem = RepositoryActivity["commits"][number] & { repo: Repo };
export type PullItem = RepositoryActivity["pulls"][number] & { repo: Repo };

/** งานรอตรวจของทุก repository: พร้อมตรวจก่อน แล้วที่ไม่ขยับนานสุดก่อน (GitHub ส่งมาเท่าที่ดึงต่อ repository) */
export function openPulls(activity: RepositoryActivity[]): PullItem[] {
  return activity
    .flatMap((item) => item.pulls.map((pull) => ({ ...pull, repo: item.project })))
    .sort((a, b) => Number(a.draft) - Number(b.draft) || a.at.localeCompare(b.at));
}

/** การแก้โค้ดของทุก repository เรียงตามเวลา แบ่งตามวันของไทย */
export function commitDays(activity: RepositoryActivity[], limit = Infinity): { day: string | null; commits: CommitItem[] }[] {
  const all = activity
    .flatMap((item) => item.commits.map((commit) => ({ ...commit, repo: item.project })))
    .sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""))
    .slice(0, limit);
  const days = new Map<string | null, CommitItem[]>();
  for (const commit of all) {
    const day = commit.at ? thaiDay(new Date(commit.at)) : null;
    days.set(day, [...(days.get(day) ?? []), commit]);
  }
  return [...days].map(([day, commits]) => ({ day, commits }));
}

/** เวลาที่ขยับล่าสุดของ repository */
export function lastMove(item: RepositoryActivity): string | null {
  return [item.commits[0]?.at, item.pulls[0]?.at].filter((at): at is string => Boolean(at)).sort().at(-1) ?? null;
}
