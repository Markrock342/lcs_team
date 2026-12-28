import { TASK_COLUMNS } from "@/lib/constants";
import { dayDiff, shiftDay, shortDay } from "@/lib/thai-date";
import type { Task, TaskStatus } from "@/lib/types";

export type TaskColumnKey = (typeof TASK_COLUMNS)[number]["key"];

export function columnOf(status: TaskStatus) {
  return TASK_COLUMNS.find((column) => column.statuses.includes(status)) ?? TASK_COLUMNS[0];
}

/** ขั้นถัดไปของงาน กดครั้งเดียวไม่ต้องเลือกจากรายการ */
export function nextStep(status: TaskStatus): { to: TaskStatus; label: string } | null {
  if (status === "in_progress") return { to: "review", label: "ส่งตรวจ" };
  if (status === "review") return { to: "done", label: "ตรวจผ่าน" };
  if (status === "done") return null;
  return { to: "in_progress", label: "เริ่มทำ" };
}

/** ค่าตัวกรองสำหรับงานที่ยังไม่มีผู้รับผิดชอบ */
export const NO_ASSIGNEE = "none";

export type TaskFilters = { query: string; client: string; assignee: string; priority: string; column: "" | TaskColumnKey };
export const NO_FILTERS: TaskFilters = { query: "", client: "", assignee: "", priority: "", column: "" };

export function matchesFilters(task: Task, filters: TaskFilters): boolean {
  if (filters.client && task.client_id !== filters.client) return false;
  if (filters.assignee && (task.assigned_to ?? NO_ASSIGNEE) !== filters.assignee) return false;
  if (filters.priority && task.priority !== filters.priority) return false;
  if (filters.column && columnOf(task.status).key !== filters.column) return false;
  const query = filters.query.trim().toLowerCase();
  if (!query) return true;
  return [task.title, task.description, task.client?.name, task.assignee?.display_name]
    .some((value) => value?.toLowerCase().includes(query));
}

/** งานหลักหนึ่งแถว พร้อมงานย่อยที่ตรงเงื่อนไข */
export type TaskGroupRow = { task: Task; subtasks: Task[]; due: string | null };

function earliest(days: (string | null)[]): string | null {
  return days.filter((day): day is string => Boolean(day)).sort()[0] ?? null;
}

export function subtasksByParent(tasks: Task[]): Map<string, Task[]> {
  const map = new Map<string, Task[]>();
  for (const task of tasks) if (task.parent_id) map.set(task.parent_id, [...(map.get(task.parent_id) ?? []), task]);
  return map;
}

/** งานหลักที่ยังมีงานย่อยค้าง มีคนรับผิดชอบอยู่แล้วที่งานย่อย */
export function sharedTaskIds(tasks: Task[]): Set<string> {
  return new Set(tasks.filter((task) => task.parent_id && task.status !== "done").map((task) => task.parent_id!));
}

/** งานของฉันที่ยังไม่เสร็จ รวมงานย่อย แถวละงาน */
export function myRows(tasks: Task[], userId: string, filters: TaskFilters): TaskGroupRow[] {
  return tasks
    .filter((task) => task.assigned_to === userId && task.status !== "done" && matchesFilters(task, filters))
    .map((task) => ({ task, subtasks: [], due: task.due_date }));
}

/** งานทั้งทีมที่ยังไม่เสร็จ งานย่อยอยู่ใต้งานหลัก และดันงานหลักขึ้นตามงานย่อยที่ใกล้ส่งสุด */
export function teamRows(tasks: Task[], filters: TaskFilters): TaskGroupRow[] {
  const children = subtasksByParent(tasks);
  const ids = new Set(tasks.map((task) => task.id));
  return tasks
    .filter((task) => !task.parent_id || !ids.has(task.parent_id))
    .flatMap((task) => {
      const open = (children.get(task.id) ?? []).filter((child) => child.status !== "done");
      if (task.status === "done" && !open.length) return [];
      // งานที่แบ่งให้หลายคนแล้วไม่นับว่าขาดผู้รับผิดชอบ
      const shared = filters.assignee === NO_ASSIGNEE && open.length > 0;
      const selfMatch = task.status !== "done" && !shared && matchesFilters(task, filters);
      const matched = open.filter((child) => matchesFilters(child, filters));
      if (!selfMatch && !matched.length) return [];
      const shown = selfMatch && !matched.length ? open : matched;
      return [{ task, subtasks: shown, due: earliest([task.status === "done" ? null : task.due_date, ...open.map((child) => child.due_date)]) }];
    });
}

export function doneRows(tasks: Task[], filters: TaskFilters): Task[] {
  return tasks
    .filter((task) => task.status === "done" && matchesFilters(task, { ...filters, column: "" }))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export type DueGroupKey = "overdue" | "today" | "week" | "later" | "none";
export const DUE_GROUP_LABELS: Record<DueGroupKey, string> = {
  overdue: "เลยกำหนด",
  today: "วันนี้",
  week: "ภายใน 7 วัน",
  later: "ถัดไป",
  none: "ยังไม่มีกำหนดส่ง",
};

export function dueGroup(due: string | null, today: string): DueGroupKey {
  if (!due) return "none";
  if (due < today) return "overdue";
  if (due === today) return "today";
  return due <= shiftDay(today, 7) ? "week" : "later";
}

const PRIORITY_RANK: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

/** แบ่งตามวันส่ง ในกลุ่มเรียงใกล้ส่งก่อน แล้วตามความสำคัญ */
export function groupByDue(rows: TaskGroupRow[], today: string): { key: DueGroupKey; rows: TaskGroupRow[] }[] {
  const sorted = [...rows].sort((a, b) =>
    (a.due ?? "9999").localeCompare(b.due ?? "9999")
    || (PRIORITY_RANK[a.task.priority] ?? 2) - (PRIORITY_RANK[b.task.priority] ?? 2)
    || b.task.created_at.localeCompare(a.task.created_at));
  return (Object.keys(DUE_GROUP_LABELS) as DueGroupKey[])
    .map((key) => ({ key, rows: sorted.filter((row) => dueGroup(row.due, today) === key) }))
    .filter((group) => group.rows.length);
}

/** ข้อความวันส่งแบบสั้นสำหรับแถวรายการ */
export function dueText(task: Pick<Task, "due_date" | "status">, today: string): { text: string; late: boolean; soon: boolean } | null {
  if (!task.due_date) return null;
  const left = dayDiff(today, task.due_date);
  if (task.status === "done") return { text: shortDay(task.due_date, today), late: false, soon: false };
  if (left < 0) return { text: `เลย ${-left} วัน`, late: true, soon: false };
  if (left === 0) return { text: "ส่งวันนี้", late: false, soon: true };
  if (left === 1) return { text: "ส่งพรุ่งนี้", late: false, soon: true };
  return { text: shortDay(task.due_date, today), late: false, soon: false };
}
