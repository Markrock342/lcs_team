import { shiftDay } from "@/lib/thai-date";
import type { Task } from "@/lib/types";

export type FollowUp = { id: string; kind: "chat" | "deal" | "prospect" | "invoice" | "notice"; title: string; detail: string; href: string; action: string; late: boolean };

const byDue = (a: Task, b: Task) => (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999") || Number(b.priority === "urgent") - Number(a.priority === "urgent");

/** งานของฉันที่ควรเห็นวันนี้: เลยกำหนด ถึงกำหนด กำลังทำอยู่ ด่วน หรือส่งภายใน 3 วัน */
export function myDay(tasks: Task[], userId: string, today: string): Task[] {
  const soon = shiftDay(today, 3);
  return tasks
    .filter((task) => task.assigned_to === userId && (task.status === "pending" || task.status === "waiting" || task.status === "in_progress"))
    .filter((task) => task.status === "in_progress" || task.priority === "urgent" || Boolean(task.due_date && task.due_date <= soon))
    .sort(byDue);
}

/** งานรอฉันตรวจ: ฉันเป็นคนสั่ง หรือฉันดูแลทั้งทีม แต่ไม่ใช่งานที่ฉันทำเอง */
export function toReview(tasks: Task[], userId: string, leadsTeam: boolean): Task[] {
  return tasks.filter((task) => task.status === "review" && task.assigned_to !== userId && (leadsTeam || task.created_by === userId)).sort(byDue);
}

export type FirstThing = { type: "task"; task: Task; why: string } | { type: "follow"; item: FollowUp; why: string };

/** สิ่งเดียวที่ควรทำก่อน เรียงจากเลยกำหนด → ถึงกำหนดวันนี้ → คนรอคำตอบ → งานที่ทำค้างไว้ */
export function firstThing(mine: Task[], review: Task[], follow: FollowUp[], today: string): FirstThing | null {
  const task = (item: Task | undefined, why: string): FirstThing | null => (item ? { type: "task", task: item, why } : null);
  const other = (item: FollowUp | undefined, why: string): FirstThing | null => (item ? { type: "follow", item, why } : null);
  return task(mine.find((item) => item.due_date && item.due_date < today), "เลยกำหนดแล้ว")
    ?? task(mine.find((item) => item.due_date === today), "ต้องส่งวันนี้")
    ?? other(follow.find((item) => item.late), "เลยวันนัดแล้ว")
    ?? task(review[0], "มีคนรอคุณตรวจ")
    ?? other(follow.find((item) => item.kind === "chat"), "มีคนรอคำตอบ")
    ?? other(follow.find((item) => item.kind !== "notice"), "นัดไว้วันนี้")
    ?? task(mine.find((item) => item.status === "in_progress"), "ทำค้างไว้")
    ?? task(mine[0], "ใกล้ถึงกำหนด");
}
