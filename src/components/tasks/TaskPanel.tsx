"use client";

import { useEffect, useRef, useState } from "react";
import { CornerDownRight, ExternalLink, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { Button, Drawer, EmptyState, ErrorState, Select } from "@/components/ui";
import { ChoiceChips, FormDisclosure } from "@/components/form-ui";
import { ListSkeleton } from "@/components/Skeleton";
import { TaskAttachments } from "@/components/TaskAttachments";
import { TaskChecklist } from "@/components/TaskChecklist";
import { TimeTracker } from "@/components/TimeTracker";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { TASK_COLUMNS, TASK_PRIORITY_LABELS } from "@/lib/constants";
import { attachToTask, pastedFiles, toPending } from "@/lib/tasks/files";
import { columnOf, type TaskColumnKey } from "@/lib/tasks/rules";
import { thaiDay } from "@/lib/thai-date";
import type { Profile, Task, TaskPriority } from "@/lib/types";
import { DraftField } from "./DraftField";
import { TaskRow } from "./TaskRow";
import type { TasksApi } from "./use-tasks";

/** ลิงก์ที่อยู่ในรายละเอียด กดเปิดได้โดยไม่ต้องคัดลอก */
function Links({ text }: { text: string | null }) {
  const urls = [...new Set(text?.match(/https?:\/\/[^\s<>"]+/g) ?? [])];
  if (!urls.length) return null;
  return (
    <ul className="mt-1.5">
      {urls.map((url) => (
        <li key={url}>
          <a href={url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-2 text-sm font-medium text-accent hover:underline">
            <ExternalLink size={15} aria-hidden className="shrink-0" /><span className="truncate">{url}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

function PersonOptions({ people, current, empty }: { people: Profile[]; current?: Profile | null; empty: string }) {
  // คนที่เคยรับงานแต่ตอนนี้รับใหม่ไม่ได้ ยังต้องเห็นชื่อ
  const extra = current && !people.some((person) => person.id === current.id) ? [current] : [];
  return (
    <>
      <option value="">{empty}</option>
      {[...extra, ...people].map((person) => <option key={person.id} value={person.id}>{person.display_name}</option>)}
    </>
  );
}

function AddSubtask({ parent, api }: { parent: Task; api: TasksApi }) {
  const [title, setTitle] = useState("");
  // รหัสเดิมจนกว่าจะสำเร็จ กดซ้ำจึงไม่ได้งานย่อยสองใบ
  const [id, setId] = useState(() => crypto.randomUUID());
  const [person, setPerson] = useState("");
  const [saving, setSaving] = useState(false);
  const { toast } = useActionFeedback();

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    try {
      await api.create({ id, title, parent_id: parent.id, client_id: parent.client_id, due_date: parent.due_date, assigned_to: person || null }, parent.title);
      setTitle("");
      setId(crypto.randomUUID());
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "เพิ่มงานย่อยไม่สำเร็จ ลองอีกครั้ง");
    }
    setSaving(false);
  }

  return (
    <form onSubmit={submit} className="flex flex-wrap gap-2">
      <input
        aria-label="ชื่องานย่อย"
        placeholder="เพิ่มงานย่อย"
        maxLength={500}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        className="min-h-11 min-w-40 flex-[2] rounded-xl border border-border bg-background px-3 text-base"
      />
      <select
        aria-label="ผู้รับผิดชอบงานย่อย"
        value={person}
        onChange={(event) => setPerson(event.target.value)}
        className="min-h-11 min-w-28 flex-1 rounded-xl border border-border bg-background px-3 text-base"
      >
        <PersonOptions people={api.people} empty="ใครทำ" />
      </select>
      <Button type="submit" variant="secondary" loading={saving} disabled={!title.trim()} aria-label="เพิ่มงานย่อย">
        <Plus size={18} aria-hidden />
      </Button>
    </form>
  );
}

function TaskDetails({ task, api, onOpen, onClose }: { task: Task; api: TasksApi; onOpen: (id: string) => void; onClose: () => void }) {
  const { toast } = useActionFeedback();
  const readOnly = !api.canEdit;
  const today = thaiDay();
  const parent = task.parent_id ? api.tasks.find((row) => row.id === task.parent_id) : undefined;
  const subtasks = api.tasks.filter((row) => row.parent_id === task.id).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const done = subtasks.filter((row) => row.status === "done").length;
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // สลับไปงานหลัก/งานย่อยแล้วปุ่มเดิมหายไป ดึงโฟกัสกลับเข้าแผง
    if (document.activeElement === document.body) root.current?.closest<HTMLElement>('[role="dialog"]')?.focus();
  }, []);

  async function pasteFiles(event: React.ClipboardEvent) {
    const files = pastedFiles(event.clipboardData);
    if (!files.length || readOnly) return;
    event.preventDefault();
    const results = await Promise.all(toPending(files).map((item) => attachToTask(task.id, item)));
    const failed = results.filter((result) => !result.attachment);
    toast(failed.length ? `แนบไม่สำเร็จ ${failed.length} ไฟล์: ${failed[0].item.error}` : "แนบไฟล์แล้ว");
  }

  return (
    <div ref={root} className="space-y-6">
      {parent && (
        <button type="button" onClick={() => onOpen(parent.id)} className="-mb-3 flex min-h-11 max-w-full items-center gap-2 text-sm text-muted hover:text-accent">
          <CornerDownRight size={15} className="shrink-0" aria-hidden />
          <span className="truncate">งานหลัก: {parent.title}</span>
        </button>
      )}
      <DraftField label="ชื่องาน" value={task.title} readOnly={readOnly} required onSave={(title, seen) => api.save(task, { title }, { title: seen })} />
      {readOnly ? (
        <p className="text-sm text-muted">สถานะ <span className="font-semibold text-foreground">{columnOf(task.status).label}</span></p>
      ) : (
        <ChoiceChips<TaskColumnKey>
          label="สถานะ"
          value={columnOf(task.status).key}
          options={TASK_COLUMNS.map((column) => ({ value: column.key, label: column.label, tone: column.key === "done" ? "green" : "accent" }))}
          onChange={(key) => void api.changeStatus(task, TASK_COLUMNS.find((column) => column.key === key)!.to)}
        />
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="ผู้รับผิดชอบ" disabled={readOnly} value={task.assigned_to ?? ""} onChange={(event) => void api.save(task, { assigned_to: event.target.value || null })}>
          <PersonOptions people={api.people} current={task.assignee} empty="ยังไม่มีผู้รับผิดชอบ" />
        </Select>
        <DraftField
          label="กำหนดส่ง"
          kind="date"
          value={task.due_date ?? ""}
          readOnly={readOnly}
          onSave={(day, seen) => api.save(task, { due_date: day || null }, { due_date: seen || null })}
        />
      </div>
      <div>
      <DraftField
        label="รายละเอียด"
        kind="long"
        value={task.description ?? ""}
        readOnly={readOnly}
        placeholder={readOnly ? "ไม่มีรายละเอียด" : "พิมพ์รายละเอียด หรือวางรูปเพื่อแนบ"}
        onPaste={(event) => void pasteFiles(event)}
        onSave={(text, seen) => api.save(task, { description: text.trim() || null }, { description: seen || null })}
      />
      <Links text={task.description} />
      </div>
      {parent?.description && (
        <div className="rounded-xl bg-surface-soft p-3.5">
          <p className="text-sm font-medium text-muted">รายละเอียดงานหลัก</p>
          <p className="mt-1 whitespace-pre-wrap text-[0.9375rem] wrap-anywhere">{parent.description}</p>
          <Links text={parent.description} />
        </div>
      )}

      <TaskAttachments taskId={task.id} />
      {parent && <TaskAttachments taskId={parent.id} title="ไฟล์ของงานหลัก" readOnly />}

      {!task.parent_id && (subtasks.length > 0 || !readOnly) && (
        <section className="space-y-2">
          <h3 className="text-sm font-medium text-muted">งานย่อย{subtasks.length > 0 && ` เสร็จ ${done} จาก ${subtasks.length}`}</h3>
          {subtasks.length > 0 && (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {subtasks.map((child) => (
                <TaskRow key={child.id} task={child} nested today={today} canEdit={api.canEdit} onOpen={onOpen} onNext={(row, to) => void api.changeStatus(row, to)} />
              ))}
            </ul>
          )}
          {!readOnly && <AddSubtask parent={task} api={api} />}
        </section>
      )}

      <TaskChecklist taskId={task.id} />

      <FormDisclosure title="เพิ่มเติม" hint="โปรเจกต์ ความสำคัญ วันเริ่ม จับเวลา" icon={<SlidersHorizontal size={18} />}>
        <Select label="โปรเจกต์" disabled={readOnly} value={task.client_id ?? ""} onChange={(event) => void api.save(task, { client_id: event.target.value || null })}>
          <option value="">ไม่ระบุ</option>
          {api.clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
        </Select>
        <Select label="ความสำคัญ" disabled={readOnly} value={task.priority} onChange={(event) => void api.save(task, { priority: event.target.value as TaskPriority })}>
          {Object.entries(TASK_PRIORITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <DraftField
          label="วันเริ่ม"
          kind="date"
          value={task.start_date ?? ""}
          readOnly={readOnly}
          onSave={(day, seen) => api.save(task, { start_date: day || null }, { start_date: seen || null })}
        />
        {!readOnly && <TimeTracker taskId={task.id} taskTitle={task.title} />}
      </FormDisclosure>

      {!readOnly && (
        <Button type="button" variant="ghost" className="text-(--status-red-fg)" onClick={() => { onClose(); api.remove(task); }}>
          <Trash2 size={16} aria-hidden /> ลบงาน
        </Button>
      )}
    </div>
  );
}

/** แผงรายละเอียดงาน เปิดได้จากทุกหน้าที่มีรหัสงาน */
export function TaskPanel({ taskId, api, onOpen, onClose }: { taskId: string | null; api: TasksApi; onOpen: (id: string) => void; onClose: () => void }) {
  const task = taskId ? api.tasks.find((row) => row.id === taskId) : undefined;
  const missing = taskId && !task && !api.loading && !api.error ? taskId : null;
  const [checked, setChecked] = useState<string | null>(null);
  const { reload } = api;

  useEffect(() => {
    // งานที่คนอื่นเพิ่งสร้างอาจยังไม่อยู่ในรายการ ตรวจกับระบบหนึ่งครั้งก่อนบอกว่าไม่พบ
    if (!missing || checked === missing) return;
    let live = true;
    void reload().catch(() => undefined).then(() => { if (live) setChecked(missing); });
    return () => { live = false; };
  }, [missing, checked, reload]);

  return (
    <Drawer open={Boolean(taskId)} onClose={onClose} title={task?.parent_id ? "งานย่อย" : "งาน"}>
      {task ? (
        <TaskDetails key={task.id} task={task} api={api} onOpen={onOpen} onClose={onClose} />
      ) : api.loading || (missing && checked !== missing) ? (
        <ListSkeleton rows={4} label="กำลังโหลดงาน" />
      ) : api.error ? (
        <ErrorState description={api.error.message} onRetry={() => void api.reload()} />
      ) : (
        <EmptyState icon={<Trash2 size={24} />} title="ไม่พบงานนี้" description="งานอาจถูกลบไปแล้ว" action={<Button variant="secondary" onClick={onClose}>ปิด</Button>} />
      )}
    </Drawer>
  );
}
