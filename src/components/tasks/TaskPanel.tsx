"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, CornerDownRight, ExternalLink, Plus, SlidersHorizontal, Trash2, X } from "lucide-react";
import { Button, Drawer, EmptyState, ErrorState, Select } from "@/components/ui";
import { FormDisclosure } from "@/components/form-ui";
import { useKeptText } from "@/hooks/useKeptText";
import { ListSkeleton } from "@/components/Skeleton";
import { StageBar, StageLabel, StageRing, countStages, stageIndex } from "@/components/StageRing";
import { TaskAttachments } from "@/components/TaskAttachments";
import { TaskChecklist } from "@/components/TaskChecklist";
import { TimeTracker } from "@/components/TimeTracker";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { TASK_COLUMNS, TASK_PRIORITY_LABELS } from "@/lib/constants";
import { attachToTask, pastedFiles, toPending } from "@/lib/tasks/files";
import { dueText, nextStep } from "@/lib/tasks/rules";
import { thaiDay } from "@/lib/thai-date";
import type { Profile, Task, TaskPriority } from "@/lib/types";
import { DraftField } from "./DraftField";
import { TaskRow, TaskSheet } from "./TaskRow";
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
  const [title, setTitle] = useKeptText(`subtask:${parent.id}`);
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
        className="min-h-11 min-w-40 flex-[2] rounded-lg border border-control bg-card px-3 text-base lg:min-h-10 lg:text-sm"
      />
      <select
        aria-label="ผู้รับผิดชอบงานย่อย"
        value={person}
        onChange={(event) => setPerson(event.target.value)}
        className="min-h-11 min-w-28 flex-1 rounded-lg border border-control bg-card px-3 text-base lg:min-h-10 lg:text-sm"
      >
        <PersonOptions people={api.people} empty="ใครทำ" />
      </select>
      <Button type="submit" variant="secondary" loading={saving} disabled={!title.trim()} aria-label="เพิ่มงานย่อย">
        <Plus size={18} aria-hidden />
      </Button>
    </form>
  );
}

/** แถวข้อมูล: ป้ายซ้าย ค่าขวา ดูเป็นข้อความจนกว่าจะแตะ */
function Property({ label, aside, children }: { label: string; aside?: React.ReactNode; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <div className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-2 lg:grid-cols-[7rem_minmax(0,1fr)]">
      <label htmlFor={id} className="text-sm text-muted">{label}</label>
      <div className="flex min-w-0 items-center gap-2"><div className="min-w-0 flex-1">{children(id)}</div>{aside}</div>
    </div>
  );
}

const QUIET = "border-transparent bg-transparent hover:border-control disabled:border-transparent disabled:bg-transparent disabled:text-foreground";

/** 4 ขั้นเรียงกัน แตะเพื่อย้าย */
function StageSteps({ task, onPick }: { task: Task; onPick: (to: Task["status"]) => void }) {
  const at = stageIndex(task.status);
  return (
    <div role="group" aria-label="สถานะ" className="grid grid-cols-4 gap-1 rounded-xl bg-surface-raised p-1">
      {TASK_COLUMNS.map((column, index) => (
        <button
          key={column.key}
          type="button"
          aria-pressed={index === at}
          onClick={() => onPick(column.to)}
          className="flex min-h-14 touch-manipulation flex-col items-center justify-center gap-1 rounded-lg text-xs text-muted transition-colors hover:text-foreground aria-pressed:bg-card aria-pressed:font-semibold aria-pressed:text-foreground"
        >
          <StageRing status={column.to} size={18} />{column.label}
        </button>
      ))}
    </div>
  );
}

function TaskDetails({ task, api, onOpen, onClose }: { task: Task; api: TasksApi; onOpen: (id: string) => void; onClose: () => void }) {
  const { toast } = useActionFeedback();
  const readOnly = !api.canEdit;
  const today = thaiDay();
  const due = dueText(task, today);
  const parent = task.parent_id ? api.tasks.find((row) => row.id === task.parent_id) : undefined;
  const subtasks = api.tasks.filter((row) => row.parent_id === task.id).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const done = subtasks.filter((row) => row.status === "done").length;
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // สลับไปงานหลัก/งานย่อยแล้วปุ่มเดิมหายไป ดึงโฟกัสกลับเข้าแผง
    if (document.activeElement === document.body) root.current?.closest<HTMLElement>("[data-task-panel], [role=dialog]")?.focus();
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
      <div>
        {parent && (
          <button type="button" onClick={() => onOpen(parent.id)} className="flex min-h-11 max-w-full items-center gap-2 text-sm text-muted hover:text-accent lg:min-h-8">
            <CornerDownRight size={15} className="shrink-0" aria-hidden />
            <span className="truncate">งานหลัก: {parent.title}</span>
          </button>
        )}
        <DraftField keep={`${task.id}:title`} label="ชื่องาน" value={task.title} readOnly={readOnly} required onSave={(title, seen) => api.save(task, { title }, { title: seen })} />
      </div>
      {readOnly ? <StageLabel status={task.status} /> : <StageSteps task={task} onPick={(to) => void api.changeStatus(task, to)} />}
      <div className="space-y-0.5">
        <Property label="ผู้รับผิดชอบ">{(id) => (
          <Select id={id} className={QUIET} disabled={readOnly} value={task.assigned_to ?? ""} onChange={(event) => void api.save(task, { assigned_to: event.target.value || null })}>
            <PersonOptions people={api.people} current={task.assignee} empty="ยังไม่มี" />
          </Select>
        )}</Property>
        <Property label="กำหนดส่ง" aside={(due?.late || due?.soon) && <span className={`shrink-0 rounded-lg px-2.5 py-1 text-sm font-semibold ${due.late ? "status-red" : "status-amber"}`}>{due.text}</span>}>{(id) => (
          <DraftField keep={`${task.id}:due`} id={id} label="กำหนดส่ง" kind="date" value={task.due_date ?? ""} readOnly={readOnly} onSave={(day, seen) => api.save(task, { due_date: day || null }, { due_date: seen || null })} />
        )}</Property>
        <Property label="โปรเจกต์">{(id) => (
          <Select id={id} className={QUIET} disabled={readOnly} value={task.client_id ?? ""} onChange={(event) => void api.save(task, { client_id: event.target.value || null })}>
            <option value="">ไม่ระบุ</option>
            {api.clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
          </Select>
        )}</Property>
        <Property label="ความสำคัญ">{(id) => (
          <Select id={id} className={QUIET} disabled={readOnly} value={task.priority} onChange={(event) => void api.save(task, { priority: event.target.value as TaskPriority })}>
            {Object.entries(TASK_PRIORITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        )}</Property>
      </div>
      <div>
      <h3 className="text-sm font-semibold">รายละเอียด</h3>
      <DraftField
        keep={`${task.id}:description`}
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
          <p className="mt-1 whitespace-pre-wrap text-sm wrap-anywhere">{parent.description}</p>
          <Links text={parent.description} />
        </div>
      )}

      <TaskAttachments taskId={task.id} />
      {parent && <TaskAttachments taskId={parent.id} title="ไฟล์ของงานหลัก" readOnly />}

      {!task.parent_id && (subtasks.length > 0 || !readOnly) && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">งานย่อย{subtasks.length > 0 && <span className="font-normal text-muted"> เสร็จ {done} จาก {subtasks.length}</span>}</h3>
          {subtasks.length > 0 && <StageBar counts={countStages(subtasks)} />}
          {subtasks.length > 0 && (
            <TaskSheet className="-mx-5 rounded-none! border-x-0!"><ul className="divide-y divide-border">
              {subtasks.map((child) => (
                <TaskRow key={child.id} task={child.client_id === task.client_id ? { ...child, client: undefined } : child} today={today} canEdit={api.canEdit} onOpen={onOpen} onNext={(row, to) => void api.changeStatus(row, to)} />
              ))}
            </ul></TaskSheet>
          )}
          {!readOnly && <AddSubtask parent={task} api={api} />}
        </section>
      )}

      <TaskChecklist taskId={task.id} />

      <FormDisclosure title="วันเริ่มและเวลาทำงาน" icon={<SlidersHorizontal size={18} />}>
        <Property label="วันเริ่ม">{(id) => <DraftField
          keep={`${task.id}:start`}
          id={id}
          label="วันเริ่ม"
          kind="date"
          value={task.start_date ?? ""}
          readOnly={readOnly}
          onSave={(day, seen) => api.save(task, { start_date: day || null }, { start_date: seen || null })}
        />}</Property>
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

/** ปุ่มขั้นถัดไป อยู่ท้ายแผงเสมอ ไม่ต้องเลื่อนหา */
function NextFooter({ task, api }: { task: Task; api: TasksApi }) {
  const step = nextStep(task.status);
  if (!step) return null;
  // งานที่ยังไม่มีคนทำ บอกให้ชัดว่ากดแล้วใครรับ
  const take = !task.assigned_to && step.to === "in_progress" && api.people.some((person) => person.id === api.userId);
  return (
    <Button type="button" className="min-h-12 w-full text-base" onClick={() => void api.changeStatus(task, step.to, take)}>
      {step.to === "done" && <Check size={18} aria-hidden />}{take ? "รับและเริ่มทำ" : step.label}
    </Button>
  );
}

/** แผงค้างข้างรายการบนจอกว้าง ไม่บังรายการและไม่ล็อกหน้า */
function DockedPanel({ taskId, title, onClose, footer, children }: { taskId: string; title: string; onClose: () => void; footer?: React.ReactNode; children: React.ReactNode }) {
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef(onClose);
  const beforeRef = useRef<HTMLElement | null>(null);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => {
    // ปิดแล้วกลับไปแถวของงานที่ดูอยู่ล่าสุด
    const active = document.activeElement as HTMLElement | null;
    if (active !== document.body && !panelRef.current?.contains(active)) beforeRef.current = active;
  }, [taskId]);
  useEffect(() => {
    const panel = panelRef.current;
    panel?.focus({ preventScroll: true });
    function onKey(event: KeyboardEvent) {
      const target = event.target as Element;
      // ช่องค้นหาของหน้าใช้ Esc ล้างคำค้นเอง
      if (!panel?.contains(target) && target.matches("input, textarea, select")) return;
      // มีหน้าต่างซ้อนอยู่ ให้หน้าต่างนั้นปิดก่อน
      if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector("[aria-modal=true], dialog[open]")) closeRef.current();
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (!document.activeElement || document.activeElement === document.body || panel?.contains(document.activeElement)) beforeRef.current?.focus({ preventScroll: true });
    };
  }, []);
  return (
    <aside ref={panelRef} data-task-panel tabIndex={-1} aria-label={title} className="sticky top-20 flex h-[calc(100dvh-6.5rem)] flex-col overflow-clip rounded-2xl border border-border bg-card focus-visible:outline-none">
      <div className="flex shrink-0 items-center justify-between border-b border-border gap-2 pl-5 pr-2">
        <h2 className="truncate text-sm text-muted">{title}</h2>
        <button type="button" onClick={onClose} aria-label="ปิด" className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-card-hover hover:text-foreground"><X size={18} aria-hidden /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">{children}</div>
      {footer && <div className="shrink-0 border-t border-border px-5 py-3">{footer}</div>}
    </aside>
  );
}

/** แผงรายละเอียดงาน เปิดได้จากทุกหน้าที่มีรหัสงาน */
export function TaskPanel({ taskId, api, docked = false, onOpen, onClose }: { taskId: string | null; api: TasksApi; docked?: boolean; onOpen: (id: string) => void; onClose: () => void }) {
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

  const title = [task?.parent_id ? "งานย่อย" : "งาน", task?.client?.name].filter(Boolean).join(" · ");
  const footer = task && api.canEdit && nextStep(task.status) ? <NextFooter task={task} api={api} /> : undefined;
  const body = task ? (
    <TaskDetails key={task.id} task={task} api={api} onOpen={onOpen} onClose={onClose} />
  ) : api.loading || (missing && checked !== missing) ? (
    <ListSkeleton rows={4} label="กำลังโหลดงาน" />
  ) : api.error ? (
    <ErrorState description={api.error.message} onRetry={() => void api.reload()} />
  ) : (
    <EmptyState icon={<Trash2 size={24} />} title="ไม่พบงานนี้" description="งานอาจถูกลบไปแล้ว" action={<Button variant="secondary" onClick={onClose}>ปิด</Button>} />
  );

  if (docked) return taskId ? <DockedPanel taskId={taskId} title={title} onClose={onClose} footer={footer}>{body}</DockedPanel> : null;
  return <Drawer quietTitle open={Boolean(taskId)} onClose={onClose} title={title} footer={footer}>{body}</Drawer>;
}
