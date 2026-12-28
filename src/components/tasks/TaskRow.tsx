"use client";

import { useRef, useState } from "react";
import { AlertTriangle, CalendarDays, ChevronDown, ListChecks, Paperclip, UserRound } from "lucide-react";
import { Avatar } from "@/components/ui";
import { StageRing } from "@/components/StageRing";
import { TASK_STATUS_LABELS } from "@/lib/constants";
import { dueText, nextStep } from "@/lib/tasks/rules";
import type { Task, TaskStatus } from "@/lib/types";
import { StageMenu } from "./StageMenu";
import { useSwipeRight } from "./use-swipe";

export type RowActions = {
  canEdit: boolean;
  today: string;
  /** งานของตัวเองล้วน ไม่ต้องบอกซ้ำว่าใครทำ */
  mine?: boolean;
  /** อยู่ในหน้าโปรเจกต์แล้ว ไม่ต้องบอกชื่อโปรเจกต์ซ้ำ ช่องนั้นใช้บอกงานหลักแทน */
  inProject?: boolean;
  /** งานที่เปิดค้างอยู่ในแผงข้าง */
  openId?: string | null;
  onOpen: (id: string) => void;
  onNext: (task: Task, to: TaskStatus) => void;
};

/** คอลัมน์ของตารางงาน ใช้เมื่อกรอบกว้างพอ แคบกว่านั้นเป็นแถวสองบรรทัด */
const COLUMNS = "@4xl:grid @4xl:grid-cols-[7.5rem_minmax(0,1.5fr)_minmax(0,1fr)_8.5rem_7.5rem_4.5rem_6rem] @4xl:gap-x-3";
const MY_COLUMNS = "@4xl:grid @4xl:grid-cols-[7.5rem_minmax(0,1.5fr)_minmax(0,1fr)_7.5rem_4.5rem_6rem] @4xl:gap-x-3";

/** แผ่นขาวของรายการงาน · head = มีหัวคอลัมน์เมื่อกว้างพอ */
export function TaskSheet({ head = false, mine = false, inProject = false, className = "", children }: { head?: boolean; mine?: boolean; inProject?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div className={`@container overflow-clip rounded-2xl border border-border bg-card ${className}`}>
      {head && (
        <div aria-hidden className={`hidden h-9 items-center border-b border-border px-4 text-xs text-muted ${mine ? MY_COLUMNS : COLUMNS}`}>
          <span>ขั้น</span><span>งาน</span><span>{inProject ? "งานหลัก" : "โปรเจกต์"}</span>{!mine && <span>ผู้รับผิดชอบ</span>}<span>กำหนดส่ง</span><span /><span />
        </div>
      )}
      {children}
    </div>
  );
}

/** วันส่งแบบสั้น สีเปลี่ยนเมื่อใกล้หรือเลย และมีไอคอนกำกับไม่พึ่งสีอย่างเดียว */
export function DueLabel({ task, today }: { task: Pick<Task, "due_date" | "status">; today: string }) {
  const due = dueText(task, today);
  if (!due) return null;
  const Icon = due.late ? AlertTriangle : CalendarDays;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap ${due.late ? "font-semibold text-(--status-red-fg)" : due.soon ? "font-semibold text-(--status-amber-fg)" : ""}`}>
      <Icon size={14} aria-hidden /> {due.text}
    </span>
  );
}

/** tone: soft = งานเร่ง ให้ปุ่มเด่นกว่าแถวอื่น · quiet = ไม่มีกรอบบนตาราง */
export function NextStepButton({ task, onNext, tone = "line", className = "" }: { task: Task; onNext: RowActions["onNext"]; tone?: "line" | "soft" | "quiet"; className?: string }) {
  const step = nextStep(task.status);
  if (!step) return null;
  return (
    <button
      type="button"
      onClick={() => onNext(task, step.to)}
      aria-label={`${step.label}: ${task.title}`}
      className={`inline-flex min-h-11 shrink-0 touch-manipulation items-center justify-center gap-1 whitespace-nowrap rounded-lg border px-2.5 text-sm font-medium text-accent transition-colors hover:border-accent hover:bg-accent-soft active:bg-accent-soft lg:min-h-8 ${{ line: "border-border bg-card", soft: "border-transparent bg-accent-soft", quiet: "border-border bg-card @4xl:border-transparent @4xl:bg-transparent" }[tone]} ${className}`}
    >
      <StageRing status={step.to} size={15} className="max-lg:hidden" />
      {step.label}
    </button>
  );
}

function Assignee({ task, named = false }: { task: Task; named?: boolean }) {
  if (!task.assignee) {
    return named
      ? <span className="inline-flex items-center gap-1.5 text-muted"><UserRound size={15} aria-hidden /> ยังไม่มี</span>
      : <span title="ยังไม่มีผู้รับผิดชอบ" className="inline-flex shrink-0"><UserRound size={15} aria-hidden /><span className="sr-only">ยังไม่มีผู้รับผิดชอบ</span></span>;
  }
  return (
    <span title={task.assignee.display_name} className={`inline-flex items-center gap-2 ${named ? "min-w-0" : "shrink-0"}`}>
      <Avatar name={task.assignee.display_name} src={task.assignee.avatar_url} size="xs" />
      {named && <span className="truncate">{task.assignee.display_name}</span>}
    </span>
  );
}

function Counts({ task }: { task: Task }) {
  return (
    <>
      {Boolean(task.checklist_total) && <span className="inline-flex items-center gap-1 tabular-nums" title="รายการตรวจ"><ListChecks size={14} aria-hidden /><span className="sr-only">รายการตรวจ</span>{task.checklist_done}/{task.checklist_total}</span>}
      {Boolean(task.attachment_count) && <span className="inline-flex items-center gap-1 tabular-nums" title="ไฟล์แนบ"><Paperclip size={14} aria-hidden /><span className="sr-only">ไฟล์แนบ</span>{task.attachment_count}</span>}
    </>
  );
}

export function TaskRow({ task, subtasks = [], allSubtasks = [], parentTitle, openSubtasks = false, nested = false, ...actions }: RowActions & {
  task: Task;
  /** งานย่อยที่แสดงเมื่อกางออก */
  subtasks?: Task[];
  /** งานย่อยทั้งหมดรวมที่เสร็จแล้ว ใช้นับความคืบหน้า */
  allSubtasks?: Task[];
  parentTitle?: string;
  openSubtasks?: boolean;
  /** งานย่อยใต้งานหลัก เยื้องเข้าไปหนึ่งขั้น */
  nested?: boolean;
}) {
  const [toggled, setToggled] = useState<boolean | null>(null);
  const [menuAt, setMenuAt] = useState<DOMRect | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const open = toggled ?? openSubtasks;
  const step = actions.canEdit ? nextStep(task.status) : null;
  const swipe = useSwipeRight(rowRef, step ? () => actions.onNext(task, step.to) : undefined);
  const done = allSubtasks.filter((child) => child.status === "done").length;
  const from = parentTitle && parentTitle !== task.title ? parentTitle : undefined;
  const place = actions.inProject ? undefined : task.client?.name;
  const due = dueText(task, actions.today);
  const stage = (
    <>
      <StageRing status={task.status} />
      <span className="truncate text-sm @max-4xl:sr-only">{TASK_STATUS_LABELS[task.status]}</span>
    </>
  );

  return (
    <li className="relative">
      <div className="relative">
      {step && <span aria-hidden className="swipe-hint absolute inset-y-0 left-0 flex items-center gap-2 bg-accent-soft px-4 text-sm font-medium text-accent"><StageRing status={step.to} /> {step.label}</span>}
      <div
        ref={rowRef}
        {...swipe}
        data-open={actions.openId === task.id || undefined}
        className={`group/row relative flex min-h-16 touch-pan-y items-center gap-2 bg-card pr-3 transition-colors hover:bg-card-hover data-open:bg-accent-soft @4xl:min-h-11 @4xl:pr-4 ${nested ? "pl-6 @4xl:pl-10" : "pl-2 @4xl:pl-4"} ${actions.mine ? MY_COLUMNS : COLUMNS}`}
      >
        {actions.canEdit ? (
          <button
            type="button"
            aria-label={`ย้ายขั้น: ${task.title} ตอนนี้${TASK_STATUS_LABELS[task.status]}`}
            aria-haspopup="dialog"
            onClick={(event) => setMenuAt(menuAt ? null : event.currentTarget.getBoundingClientRect())}
            className="relative z-10 flex size-11 shrink-0 touch-manipulation items-center justify-center gap-2 rounded-lg hover:bg-surface-raised @4xl:-ml-2 @4xl:h-8 @4xl:w-auto @4xl:justify-start @4xl:px-2"
          >
            {stage}
          </button>
        ) : <span className="flex size-11 shrink-0 items-center justify-center gap-2 @4xl:size-auto @4xl:justify-start">{stage}</span>}

        <span className="flex min-w-0 flex-1 items-center gap-2">
          <button
            type="button"
            onClick={() => actions.onOpen(task.id)}
            className="min-w-0 flex-1 touch-manipulation py-1.5 text-left after:absolute after:inset-0 group-hover/row:text-accent focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent @4xl:min-h-8 @4xl:py-0"
          >
            <span className="flex items-baseline gap-2">
              <span className={`truncate font-medium @4xl:text-sm ${task.status === "done" ? "text-muted" : ""}`}>{task.title}</span>
              {task.priority === "urgent" && task.status !== "done" && <span className="shrink-0 text-sm font-semibold text-(--status-red-fg)">ด่วน</span>}
              {from && !actions.inProject && <span className="hidden min-w-0 shrink-[3] truncate text-sm font-normal text-muted @4xl:inline">{from}</span>}
            </span>
            <span className="mt-0.5 flex min-w-0 items-center gap-x-2.5 overflow-hidden whitespace-nowrap text-sm text-muted @4xl:hidden">
              <span className="sr-only">{TASK_STATUS_LABELS[task.status]}</span>
              <DueLabel task={task} today={actions.today} />
              {!actions.mine && <Assignee task={task} />}
              <span className="min-w-0 truncate">{[from, place].filter(Boolean).join(" · ")}</span>
              <Counts task={task} />
            </span>
          </button>
          {subtasks.length > 0 && (
            <button
              type="button"
              aria-expanded={open}
              aria-label={`งานย่อยของ ${task.title} เสร็จ ${done} จาก ${allSubtasks.length}`}
              onClick={() => setToggled(!open)}
              className="relative z-10 flex h-11 min-w-11 shrink-0 touch-manipulation items-center justify-center gap-0.5 rounded-lg px-1.5 text-xs tabular-nums text-muted hover:bg-surface-raised hover:text-foreground @4xl:h-7"
            >
              {done}/{allSubtasks.length}<ChevronDown size={15} aria-hidden className={`transition-transform ${open ? "" : "-rotate-90"}`} />
            </button>
          )}
        </span>

        <span className="hidden truncate text-sm text-muted @4xl:block">{actions.inProject ? from : place}</span>
        {!actions.mine && <span className="hidden min-w-0 text-sm @4xl:flex"><Assignee task={task} named /></span>}
        <span className="hidden text-sm text-muted @4xl:block"><DueLabel task={task} today={actions.today} /></span>
        <span className="hidden items-center gap-2 text-xs text-muted @4xl:flex"><Counts task={task} /></span>
        <span className="relative z-10 flex shrink-0 justify-end">{actions.canEdit && <NextStepButton task={task} onNext={actions.onNext} tone={due?.late || due?.soon ? "soft" : "quiet"} className="@4xl:w-24" />}</span>
      </div>
      </div>
      {subtasks.length > 0 && open && (
        <ul className="divide-y divide-border border-t border-border">
          {subtasks.map((child) => <TaskRow key={child.id} task={child} nested {...actions} />)}
        </ul>
      )}
      {menuAt && <StageMenu task={task} at={menuAt} onClose={() => setMenuAt(null)} onPick={(to) => actions.onNext(task, to)} />}
    </li>
  );
}
