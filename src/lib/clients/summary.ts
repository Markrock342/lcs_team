import { TASK_COLUMNS } from "@/lib/constants";
import { subtasksByParent } from "@/lib/tasks/rules";
import type { Client, ClientStatus, Task } from "@/lib/types";

export type ProjectSummary = { total: number; done: number; open: number; late: number; review: number; percent: number; nextDue: string | null; people: string[]; /** ต้องทำ กำลังทำ รอตรวจ เสร็จ */ stages: [number, number, number, number]; /** งานค้างที่ต้องส่งก่อน 3 ชิ้น */ next: Task[] };

/** สรุปงานของแต่ละโปรเจกต์ งานที่แบ่งแล้วนับที่งานย่อย */
export function projectSummaries(tasks: Task[], today: string): Map<string, ProjectSummary> {
  const children = subtasksByParent(tasks);
  const byProject = new Map<string, Task[]>();
  for (const task of tasks) {
    if (!task.client_id || children.has(task.id)) continue;
    byProject.set(task.client_id, [...(byProject.get(task.client_id) ?? []), task]);
  }
  return new Map([...byProject].map(([id, rows]) => {
    const open = rows.filter((task) => task.status !== "done");
    const done = rows.length - open.length;
    const next = open.filter((task) => task.due_date).sort((a, b) => a.due_date!.localeCompare(b.due_date!));
    return [id, {
      total: rows.length,
      done,
      open: open.length,
      late: open.filter((task) => task.due_date && task.due_date < today).length,
      review: open.filter((task) => task.status === "review").length,
      percent: Math.round((done / rows.length) * 100),
      nextDue: next[0]?.due_date ?? null,
      next: next.slice(0, 3),
      stages: TASK_COLUMNS.map((column) => rows.filter((task) => column.statuses.includes(task.status)).length) as ProjectSummary["stages"],
      people: [...new Set(open.map((task) => task.assigned_to).filter((person): person is string => Boolean(person)))],
    }];
  }));
}

export const NO_WORK: ProjectSummary = { total: 0, done: 0, open: 0, late: 0, review: 0, percent: 0, nextDue: null, people: [], stages: [0, 0, 0, 0], next: [] };

export type ProjectTab = "current" | "paused" | "completed";
export const projectTab = (status: ClientStatus): ProjectTab => (status === "paused" || status === "completed" ? status : "current");

/** เรียงที่ต้องสนใจก่อน: เลยกำหนด → รอตรวจ → ใกล้ส่ง → ชื่อ */
export function byAttention(summaries: Map<string, ProjectSummary>) {
  return (a: Client, b: Client) => {
    const [one, two] = [summaries.get(a.id) ?? NO_WORK, summaries.get(b.id) ?? NO_WORK];
    return two.late - one.late || two.review - one.review || (one.nextDue ?? "9999").localeCompare(two.nextDue ?? "9999") || a.name.localeCompare(b.name, "th");
  };
}

export function matchesProject(client: Client, query: string): boolean {
  const text = query.trim().toLowerCase();
  return !text || [client.name, client.company, client.contact_name].some((value) => value?.toLowerCase().includes(text));
}

/** ชื่อลูกค้าที่ควรแสดงคู่ชื่อโปรเจกต์ ไม่แสดงเมื่อต่างกันแค่คำอย่าง "บริษัท ... จำกัด" */
export function clientName(project: Pick<Client, "name" | "company">): string | null {
  const company = project.company?.trim();
  if (!company) return null;
  const bare = company.replace(/บริษัท|ห้างหุ้นส่วน|จำกัด|\(มหาชน\)|\bco\.,?|\bltd\.?/gi, "").trim();
  return bare && project.name.toLowerCase().includes(bare.toLowerCase()) ? null : company;
}
