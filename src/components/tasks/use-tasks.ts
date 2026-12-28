"use client";

import { useMemo } from "react";
import { useRole } from "@/components/RoleProvider";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { logActivity } from "@/lib/activity";
import { useData } from "@/lib/data/use-data";
import { neonRequest } from "@/lib/neon/client";
import { sendNotifications } from "@/lib/notifications";
import { cancelDelete, scheduleDelete, usePendingDeletes } from "@/lib/tasks/pending-delete";
import { columnOf } from "@/lib/tasks/rules";
import { notifyTaskCompleted } from "@/lib/workspace-automation";
import type { Client, Profile, Task, TaskStatus } from "@/lib/types";

type TasksData = { tasks: Task[]; clients: Client[]; profiles: Profile[] };
export type TaskChanges = Partial<Pick<Task, "title" | "description" | "client_id" | "status" | "priority" | "assigned_to" | "start_date" | "due_date">>;
export type NewTask = TaskChanges & { id?: string; title: string; parent_id?: string | null; assignees?: string[] };

const NO_DATA: TasksData = { tasks: [], clients: [], profiles: [] };

/** ข้อมูลและการกระทำกับงาน ใช้ร่วมกันทุกหน้าที่เปิดแผงงานได้ */
export function useTasks(enabled = true) {
  const { profile, can } = useRole();
  const { toast } = useActionFeedback();
  const { data, error, loading, reload, patch } = useData<TasksData>(enabled ? "/api/neon/tasks" : null);
  const hidden = usePendingDeletes();
  const { tasks: allTasks, clients, profiles } = data ?? NO_DATA;
  const tasks = useMemo(
    () => (hidden.size ? allTasks.filter((task) => !hidden.has(task.id) && !(task.parent_id && hidden.has(task.parent_id))) : allTasks),
    [allTasks, hidden],
  );
  /** คนที่รับงานได้ */
  const people = useMemo(() => profiles.filter((person) => person.role !== "guest" && person.account_type !== "BOT"), [profiles]);

  function notifyAssigned(items: { id: string; title: string; parent_id: string | null; assigned_to: string | null }[], parentTitle?: string) {
    void sendNotifications(items.filter((item) => item.assigned_to && item.assigned_to !== profile?.id).map((item) => ({
      userId: item.assigned_to!,
      title: "มีงานใหม่ให้คุณ",
      body: parentTitle && parentTitle !== item.title ? `${item.title} · ${parentTitle}` : item.title,
      link: `/tasks?open=${item.id}`,
      sourceType: "task",
      sourceId: item.id,
      kind: "task" as const,
    })));
  }

  /** เปลี่ยนบนจอทันที แล้วคืนค่าจริงเมื่อ server ไม่รับ */
  async function save(task: Task, changes: TaskChanges, seen: TaskChanges = {}): Promise<boolean> {
    const fields = Object.keys(changes) as (keyof TaskChanges)[];
    const expected = Object.fromEntries(fields.map((field) => [field, field in seen ? seen[field] : task[field]]));
    void patch((current) => ({
      ...current,
      tasks: current.tasks.map((row) => row.id !== task.id ? row : {
        ...row,
        ...changes,
        ...(changes.client_id !== undefined && { client: current.clients.find((client) => client.id === changes.client_id) ?? null }),
        ...(changes.assigned_to !== undefined && { assignee: current.profiles.find((person) => person.id === changes.assigned_to) ?? null }),
      }),
    }));
    try {
      await neonRequest("/api/neon/tasks", { method: "PATCH", body: JSON.stringify({ id: task.id, ...changes, expected }) });
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "บันทึกงานไม่สำเร็จ ลองอีกครั้ง");
      await reload().catch(() => undefined);
      return false;
    }
    if (changes.assigned_to) notifyAssigned([{ ...task, assigned_to: changes.assigned_to }]);
    if (changes.status === undefined) void logActivity("update", "task", task.id, changes.title ?? task.title, { fields });
    return true;
  }

  /** take = รับงานที่ยังไม่มีคนทำไปพร้อมกัน */
  async function changeStatus(task: Task, to: TaskStatus, take = false) {
    if (columnOf(task.status).key === columnOf(to).key) return;
    const changes: TaskChanges = take && profile ? { status: to, assigned_to: profile.id } : { status: to };
    if (!(await save(task, changes))) return;
    if (to === "done") void notifyTaskCompleted(task).catch(() => undefined);
    toast(`ย้าย ${task.title} ไป${columnOf(to).label}แล้ว`, async () => {
      await save({ ...task, ...changes }, { status: task.status, ...(take && { assigned_to: task.assigned_to }) });
    }, task.id);
  }

  function remove(task: Task) {
    const children = allTasks.filter((row) => row.parent_id === task.id).length;
    scheduleDelete(task.id, (message) => toast(message));
    toast(children ? `ลบ "${task.title}" และงานย่อย ${children} งานแล้ว` : `ลบ "${task.title}" แล้ว`, () => {
      if (!cancelDelete(task.id)) toast("เลิกทำไม่ทัน งานถูกลบไปแล้ว");
    }, task.id);
  }

  /** คืนงานที่สร้าง หรือโยน error ให้ฟอร์มแสดง */
  async function create(input: NewTask, parentTitle?: string): Promise<{ task: Task; repeated: boolean }> {
    const { task, subtasks, repeated } = await neonRequest<{ task: Task; subtasks: Task[]; repeated: boolean }>("/api/neon/tasks", {
      method: "POST",
      body: JSON.stringify(input),
    });
    // repeated = ครั้งก่อนสร้างสำเร็จแต่คำตอบหาย จึงยังไม่เคยแจ้งใคร (server กันแจ้งซ้ำให้)
    void logActivity("create", "task", task.id, task.title);
    notifyAssigned([task, ...subtasks], parentTitle);
    return { task, repeated };
  }

  return { tasks, clients, people, profiles, error, loading, reload, save, changeStatus, remove, create, canEdit: can("manage_tasks"), userId: profile?.id ?? "" };
}

export type TasksApi = ReturnType<typeof useTasks>;
