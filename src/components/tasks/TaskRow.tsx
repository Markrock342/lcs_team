"use client";

import { useState } from "react";
import { AlertTriangle, CalendarDays, Check, ChevronDown, CornerDownRight, ListChecks, Paperclip, UserRound } from "lucide-react";
import { Avatar, StatusBadge } from "@/components/ui";
import { dueText, nextStep } from "@/lib/tasks/rules";
import type { Task, TaskStatus } from "@/lib/types";

type Actions = { canEdit: boolean; today: string; onOpen: (id: string) => void; onNext: (task: Task, to: TaskStatus) => void };

/** วันส่งแบบสั้น สีเปลี่ยนเมื่อใกล้หรือเลย และมีไอคอนกำกับไม่พึ่งสีอย่างเดียว */
export function DueLabel({ task, today }: { task: Pick<Task, "due_date" | "status">; today: string }) {
  const due = dueText(task, today);
  if (!due) return null;
  const Icon = due.late ? AlertTriangle : CalendarDays;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap ${due.late ? "font-semibold text-(--status-red-fg)" : due.soon ? "font-semibold text-(--status-amber-fg)" : ""}`}>
      <Icon size={14} aria-hidden /> {due.text}
    </span>
  );
}

export function NextStepButton({ task, onNext, className = "" }: { task: Task; onNext: Actions["onNext"]; className?: string }) {
  const step = nextStep(task.status);
  if (!step) return null;
  return (
    <button
      type="button"
      onClick={() => onNext(task, step.to)}
      aria-label={`${step.label}: ${task.title}`}
      className={`inline-flex min-h-11 shrink-0 touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3.5 text-sm font-semibold transition-all hover:border-accent hover:text-accent active:scale-[0.98] ${className}`}
    >
      {step.to === "done" && <Check size={16} aria-hidden />}
      {step.label}
    </button>
  );
}

export function TaskMeta({ task, today, parentTitle }: { task: Task; today: string; parentTitle?: string }) {
  return (
    <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
      <StatusBadge status={task.status} />
      <DueLabel task={task} today={today} />
      {parentTitle && parentTitle !== task.title && <span className="inline-flex min-w-0 items-center gap-1"><CornerDownRight size={14} aria-hidden className="shrink-0" /><span className="truncate">{parentTitle}</span></span>}
      {task.client?.name && <span className="max-w-full truncate">{task.client.name}</span>}
      {task.priority === "urgent" && <span className="font-semibold text-(--status-red-fg)">ด่วน</span>}
      {Boolean(task.checklist_total) && <span className="inline-flex items-center gap-1" title="รายการตรวจ"><ListChecks size={14} aria-hidden /><span className="sr-only">รายการตรวจ</span>{task.checklist_done}/{task.checklist_total}</span>}
      {Boolean(task.attachment_count) && <span className="inline-flex items-center gap-1" title="ไฟล์แนบ"><Paperclip size={14} aria-hidden /><span className="sr-only">ไฟล์แนบ</span>{task.attachment_count}</span>}
    </span>
  );
}

function Assignee({ task }: { task: Task }) {
  if (task.assignee) return <span title={task.assignee.display_name}><Avatar name={task.assignee.display_name} src={task.assignee.avatar_url} size="sm" /></span>;
  return <span title="ยังไม่มีผู้รับผิดชอบ" className="flex size-7 items-center justify-center rounded-full border border-dashed border-border text-muted"><UserRound size={14} aria-hidden /><span className="sr-only">ยังไม่มีผู้รับผิดชอบ</span></span>;
}

export function TaskRow({ task, subtasks = [], allSubtasks = [], parentTitle, openSubtasks = false, nested = false, ...actions }: Actions & {
  task: Task;
  /** งานย่อยที่แสดงเมื่อกางออก */
  subtasks?: Task[];
  /** งานย่อยทั้งหมดรวมที่เสร็จแล้ว ใช้นับความคืบหน้า */
  allSubtasks?: Task[];
  parentTitle?: string;
  openSubtasks?: boolean;
  nested?: boolean;
}) {
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? openSubtasks;
  const done = allSubtasks.filter((child) => child.status === "done").length;

  return (
    <li className={nested ? "" : "ticket-card overflow-hidden"}>
      <div className={`flex items-center gap-3 py-2 pr-3 ${nested ? "pl-3" : "pl-4"}`}>
        <Assignee task={task} />
        <button type="button" onClick={() => actions.onOpen(task.id)} className="group min-h-12 min-w-0 flex-1 touch-manipulation py-1 text-left">
          <span className={`line-clamp-2 font-medium leading-snug wrap-anywhere group-hover:text-accent ${nested ? "text-[0.9375rem]" : ""}`}>{task.title}</span>
          <TaskMeta task={task} today={actions.today} parentTitle={parentTitle} />
        </button>
        {actions.canEdit && <NextStepButton task={task} onNext={actions.onNext} />}
      </div>
      {subtasks.length > 0 && (
        <>
          <button type="button" aria-expanded={open} onClick={() => setToggled(!open)} className="flex min-h-11 w-full touch-manipulation items-center gap-2 border-t border-border px-4 text-sm font-medium text-muted hover:bg-card-hover hover:text-foreground">
            <ChevronDown size={16} aria-hidden className={`transition-transform ${open ? "" : "-rotate-90"}`} />
            งานย่อย เสร็จ {done} จาก {allSubtasks.length}
          </button>
          {open && (
            <ul className="divide-y divide-border border-t border-border bg-surface-soft/50 pl-4">
              {subtasks.map((child) => <TaskRow key={child.id} task={child} nested {...actions} />)}
            </ul>
          )}
        </>
      )}
    </li>
  );
}
