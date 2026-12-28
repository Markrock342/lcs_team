"use client";

import { useEffect, useRef, useState } from "react";
import { ListChecks, MoreHorizontal, Paperclip, UserRound } from "lucide-react";
import { Avatar } from "@/components/ui";
import { StageRing } from "@/components/StageRing";
import { TASK_COLUMNS } from "@/lib/constants";
import { columnOf, dueText, type TaskColumnKey } from "@/lib/tasks/rules";
import type { Task, TaskStatus } from "@/lib/types";
import { StageMenu } from "./StageMenu";
import { DueLabel, NextStepButton } from "./TaskRow";

const DONE_SHOWN = 15;

type CardProps = {
  task: Task;
  parentTitle?: string;
  today: string;
  canEdit: boolean;
  mine: boolean;
  selected: boolean;
  onOpen: (id: string) => void;
  onMove: (task: Task, to: TaskStatus) => void;
  onDragEnd: () => void;
};

function BoardCard({ task, parentTitle, today, canEdit, mine, selected, onOpen, onMove, onDragEnd }: CardProps) {
  const [menuAt, setMenuAt] = useState<DOMRect | null>(null);
  const due = dueText(task, today);
  const place = [parentTitle !== task.title && parentTitle, task.client?.name].filter(Boolean);
  return (
    <>
    <article
      draggable={canEdit}
      onDragStart={(event) => { event.dataTransfer.setData("taskId", task.id); event.dataTransfer.effectAllowed = "move"; }}
      onDragEnd={onDragEnd}
      // กดตรงไหนของการ์ดก็เปิด โดยไม่ให้ปุ่มคลุมทั้งใบ บางเบราว์เซอร์เริ่มลากจากปุ่มไม่ได้
      onClick={(event) => { if (!(event.target as Element).closest("button")) onOpen(task.id); }}
      data-open={selected || undefined}
      className={`relative shrink-0 rounded-lg border border-border bg-card p-3 pb-2 transition-colors hover:border-control data-open:border-accent ${canEdit ? "lg:cursor-grab lg:active:cursor-grabbing" : "cursor-pointer"}`}
    >
      <button type="button" onClick={() => onOpen(task.id)} className={`block min-h-11 w-full touch-manipulation text-left hover:text-accent lg:min-h-0 ${canEdit ? "pr-8" : ""}`}>
        <span className="line-clamp-2 font-medium leading-snug wrap-anywhere lg:text-sm">{task.title}</span>
        {place.map((line, index) => <span key={index} className="mt-0.5 line-clamp-1 text-sm font-normal text-muted">{line}</span>)}
      </button>
      {canEdit && <button type="button" aria-haspopup="dialog" aria-label={`ย้ายขั้น: ${task.title}`} onClick={(event) => setMenuAt(menuAt ? null : event.currentTarget.getBoundingClientRect())} className="absolute right-0 top-0 flex size-11 touch-manipulation items-center justify-center rounded-lg text-muted hover:bg-surface-raised hover:text-foreground lg:right-1 lg:top-1 lg:size-8"><MoreHorizontal size={17} aria-hidden /></button>}
      <div className="mt-1.5 flex min-h-8 items-center gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-muted">
          {!mine && (task.assignee
            ? <span title={task.assignee.display_name} className="inline-flex"><Avatar name={task.assignee.display_name} src={task.assignee.avatar_url} size="xs" /><span className="sr-only">{task.assignee.display_name}</span></span>
            : <span title="ยังไม่มีผู้รับผิดชอบ" className="inline-flex"><UserRound size={15} aria-hidden /><span className="sr-only">ยังไม่มีผู้รับผิดชอบ</span></span>)}
          <DueLabel task={task} today={today} />
          {task.priority === "urgent" && task.status !== "done" && <span className="font-semibold text-(--status-red-fg)">ด่วน</span>}
          {Boolean(task.checklist_total) && <span className="inline-flex items-center gap-1 tabular-nums" title="รายการตรวจ"><ListChecks size={14} aria-hidden /><span className="sr-only">รายการตรวจ</span>{task.checklist_done}/{task.checklist_total}</span>}
          {Boolean(task.attachment_count) && <span className="inline-flex items-center gap-1 tabular-nums" title="ไฟล์แนบ"><Paperclip size={14} aria-hidden /><span className="sr-only">ไฟล์แนบ</span>{task.attachment_count}</span>}
        </div>
        {canEdit && <NextStepButton task={task} onNext={onMove} tone={due?.late || due?.soon ? "soft" : "line"} />}
      </div>
    </article>
    {menuAt && <StageMenu task={task} at={menuAt} onClose={() => setMenuAt(null)} onPick={(to) => onMove(task, to)} />}
    </>
  );
}

/** กระดาน 4 ช่อง เลื่อนแยกกัน · จอคอมลากได้ มือถือดูทีละช่อง ปัดหรือแตะแท็บ */
export function TaskBoard({ tasks, titles, today, canEdit, mine, openId, onOpen, onMove, onShowDone }: {
  tasks: Task[];
  titles: Map<string, string>;
  today: string;
  canEdit: boolean;
  mine: boolean;
  openId: string | null;
  onOpen: (id: string) => void;
  onMove: (task: Task, to: TaskStatus) => void;
  onShowDone: () => void;
}) {
  const [over, setOver] = useState<string | null>(null);
  const [shownKey, setShownKey] = useState<TaskColumnKey>("todo");
  const trackRef = useRef<HTMLDivElement>(null);
  const columns = TASK_COLUMNS.map((column) => ({ ...column, items: tasks.filter((task) => columnOf(task.status).key === column.key) }));

  useEffect(() => {
    // หมุนจอแล้วช่องที่เห็นอาจเปลี่ยน แท็บต้องตรงกับช่องนั้น
    const sync = () => {
      const track = trackRef.current;
      const key = track && TASK_COLUMNS[Math.round(track.scrollLeft / track.clientWidth)]?.key;
      if (key) setShownKey(key);
    };
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);

  function show(key: TaskColumnKey) {
    const track = trackRef.current;
    track?.scrollTo({ left: track.clientWidth * TASK_COLUMNS.findIndex((column) => column.key === key), behavior: "smooth" });
  }

  return (
    <div className="flex h-[calc(100dvh-7.6rem-var(--tabs-space))] max-lg:-mb-24 min-h-80 flex-col gap-3 lg:h-[calc(100dvh-7rem)]">
      <div role="group" aria-label="เลือกขั้นงาน" className="-mx-4 -mt-4 grid grid-cols-4 border-b border-border bg-card lg:hidden">
        {columns.map((column) => (
          <button
            key={column.key}
            type="button"
            aria-pressed={column.key === shownKey}
            onClick={() => show(column.key)}
            className="-mb-px flex min-h-13 touch-manipulation flex-col items-center justify-center gap-0.5 border-b-2 border-transparent text-xs text-muted aria-pressed:border-accent aria-pressed:font-semibold aria-pressed:text-foreground"
          >
            {column.label}
            <span className="flex items-center gap-1 tabular-nums"><StageRing status={column.to} size={15} />{column.items.length}</span>
          </button>
        ))}
      </div>
      <div
        ref={trackRef}
        onScroll={(event) => {
          const { scrollLeft, clientWidth } = event.currentTarget;
          const key = TASK_COLUMNS[Math.round(scrollLeft / clientWidth)]?.key;
          if (key && key !== shownKey) setShownKey(key);
        }}
        className="relative -mx-4 flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto scrollbar-none lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-4 lg:overflow-visible"
      >
        {columns.map((column) => {
          const shown = column.key === "done" ? column.items.slice(0, DONE_SHOWN) : column.items;
          return (
            <section
              key={column.key}
              aria-label={`${column.label} ${column.items.length} งาน`}
              onDragOver={(event) => { if (!canEdit) return; event.preventDefault(); setOver(column.key); }}
              onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null); }}
              onDrop={(event) => {
                event.preventDefault();
                setOver(null);
                const task = tasks.find((row) => row.id === event.dataTransfer.getData("taskId"));
                if (canEdit && task) onMove(task, column.to);
              }}
              className={`flex w-full shrink-0 snap-center flex-col transition-colors max-lg:px-4 lg:min-h-0 lg:w-auto lg:rounded-2xl ${over === column.key ? "bg-accent-soft" : "lg:bg-surface-raised"}`}
            >
              <h2 className="flex shrink-0 items-center gap-2 px-3 pb-1 pt-3 text-sm font-semibold max-lg:sr-only"><StageRing status={column.to} size={18} />{column.label}<span className="font-normal tabular-nums text-muted">{column.items.length}</span></h2>
              <div tabIndex={0} role="group" aria-label={`งาน${column.label}`} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain max-lg:pb-4 lg:p-2">
                {shown.map((task) => (
                  <BoardCard key={task.id} task={task} parentTitle={task.parent_id ? titles.get(task.parent_id) : undefined} today={today} canEdit={canEdit} mine={mine} selected={openId === task.id} onOpen={onOpen} onMove={onMove} onDragEnd={() => setOver(null)} />
                ))}
                {!column.items.length && <p className="px-2 py-10 text-center text-sm text-muted">ไม่มีงาน{column.label}</p>}
                {column.items.length > shown.length && <button type="button" onClick={onShowDone} className="min-h-11 shrink-0 rounded-lg text-sm font-medium text-accent hover:bg-card-hover">ดูงานที่เสร็จทั้งหมด</button>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
