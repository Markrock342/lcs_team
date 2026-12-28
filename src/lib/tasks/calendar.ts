import { dayDiff, shiftDay } from "@/lib/thai-date";
import { sharedTaskIds } from "@/lib/tasks/rules";
import type { Task } from "@/lib/types";

/** ช่วงวันของงานบนปฏิทิน งานที่มีวันเดียวก็ขึ้นเป็นหนึ่งวัน */
export function taskRange(task: Pick<Task, "start_date" | "due_date">): { start: string; end: string } | null {
  const start = task.start_date ?? task.due_date;
  const end = task.due_date ?? task.start_date;
  if (!start || !end) return null;
  return start <= end ? { start, end } : { start: end, end: start };
}

/** วันจันทร์ของแต่ละสัปดาห์ที่ครอบเดือนนั้น (month = YYYY-MM) */
export function monthWeeks(month: string): string[][] {
  const first = `${month}-01`;
  const weekday = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const weeks: string[][] = [];
  for (let monday = shiftDay(first, -weekday); monday.slice(0, 7) <= month; monday = shiftDay(monday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, index) => shiftDay(monday, index)));
  }
  return weeks;
}

export function shiftMonth(month: string, amount: number): string {
  const [year, index] = month.split("-").map(Number);
  return new Date(Date.UTC(year, index - 1 + amount, 1)).toISOString().slice(0, 7);
}

export type WeekBar = { task: Task; column: number; span: number; lane: number; before: boolean; after: boolean };

/** จัดแถบงานในหนึ่งสัปดาห์ไม่ให้ทับกัน เกินจำนวนชั้นที่โชว์ได้จะนับเป็น "อีก N งาน" ของวันนั้น */
export function weekBars(tasks: Task[], week: string[], maxLanes: number): { bars: WeekBar[]; more: number[] } {
  const [first, last] = [week[0], week[6]];
  const more = week.map(() => 0);
  const laneEnds: number[] = [];
  const bars: WeekBar[] = [];
  const items = tasks
    .map((task) => ({ task, range: taskRange(task) }))
    .filter((item): item is { task: Task; range: { start: string; end: string } } => Boolean(item.range && item.range.start <= last && item.range.end >= first))
    .sort((a, b) => a.range.start.localeCompare(b.range.start) || b.range.end.localeCompare(a.range.end));
  for (const { task, range } of items) {
    const column = Math.max(0, dayDiff(first, range.start));
    const end = Math.min(6, dayDiff(first, range.end));
    let lane = laneEnds.findIndex((used) => used < column);
    if (lane < 0) lane = laneEnds.length;
    if (lane >= maxLanes) {
      for (let day = column; day <= end; day += 1) more[day] += 1;
      continue;
    }
    laneEnds[lane] = end;
    bars.push({ task, column, span: end - column + 1, lane, before: range.start < first, after: range.end > last });
  }
  return { bars, more };
}

/** งานตามวันในเดือน สำหรับจอเล็ก: ขึ้นวันส่ง ถ้าไม่มีวันส่งขึ้นวันเริ่ม */
export function agenda(tasks: Task[], month: string): { day: string; tasks: Task[] }[] {
  const days = new Map<string, Task[]>();
  for (const task of tasks) {
    const day = task.due_date ?? task.start_date;
    if (day?.startsWith(month)) days.set(day, [...(days.get(day) ?? []), task]);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([day, list]) => ({ day, tasks: list }));
}

/** งานของวันที่เลือก: ต้องส่งวันนั้น กับที่อยู่ระหว่างวันเริ่มถึงวันส่ง */
export function dayTasks(tasks: Task[], day: string): { dueToday: Task[]; running: Task[] } {
  const dueToday = tasks.filter((task) => (task.due_date ?? task.start_date) === day);
  const running = tasks.filter((task) => { const range = taskRange(task); return range && !dueToday.includes(task) && range.start <= day && range.end >= day; });
  return { dueToday, running };
}

export type Workload = { id: string | null; open: Task[]; late: number; week: number; review: number };

/** ภาระงานรายคน คนที่มีงานเลยกำหนดอยู่บน งานที่ยังไม่มีคนทำแยกเป็นกลุ่ม id = null */
export function workloads(tasks: Task[], ids: string[], today: string): Workload[] {
  const groups = new Map<string | null, Task[]>([[null, []], ...ids.map((id): [string, Task[]] => [id, []])]);
  const shared = sharedTaskIds(tasks);
  for (const task of tasks) {
    if (task.status === "done") continue;
    // งานที่แบ่งให้หลายคนแล้ว นับที่งานย่อยของแต่ละคน
    if (!task.assigned_to && shared.has(task.id)) continue;
    groups.set(task.assigned_to, [...(groups.get(task.assigned_to) ?? []), task]);
  }
  const weekEnd = shiftDay(today, 7);
  return [...groups]
    .map(([id, open]) => ({
      id,
      open: open.sort((a, b) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999")),
      late: open.filter((task) => task.due_date && task.due_date < today).length,
      week: open.filter((task) => task.due_date && task.due_date >= today && task.due_date <= weekEnd).length,
      review: open.filter((task) => task.status === "review").length,
    }))
    .sort((a, b) => Number(a.id === null) - Number(b.id === null) || b.late - a.late || b.open.length - a.open.length);
}
