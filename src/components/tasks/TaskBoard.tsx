"use client";

import { useRef, useState } from "react";
import { ListChecks, Paperclip } from "lucide-react";
import { Avatar } from "@/components/ui";
import { SegmentedTabs } from "@/components/mobile-ui";
import { StageRing } from "@/components/StageRing";
import { TASK_COLUMNS } from "@/lib/constants";
import { columnOf, type TaskColumnKey } from "@/lib/tasks/rules";
import type { Task, TaskStatus } from "@/lib/types";
import { StageMenu } from "./StageMenu";
import { DueLabel, NextStepButton } from "./TaskRow";

const DONE_SHOWN = 15;

type CardProps = {
  task: Task;
  parentTitle?: string;
  today: string;
  canEdit: boolean;
  selected: boolean;
  onOpen: (id: string) => void;
  onMove: (task: Task, to: TaskStatus) => void;
  onDragEnd: () => void;
};

function BoardCard({ task, parentTitle, today, canEdit, selected, onOpen, onMove, onDragEnd }: CardProps) {
  const [menuAt, setMenuAt] = useState<DOMRect | null>(null);
  const place = [task.client?.name, parentTitle !== task.title && parentTitle].filter(Boolean).join(" · ");
  return (
    <article
      draggable={canEdit}
      onDragStart={(event) => { event.dataTransfer.setData("taskId", task.id); event.dataTransfer.effectAllowed = "move"; }}
      onDragEnd={onDragEnd}
      data-open={selected || undefined}
      className={`relative shrink-0 rounded-xl border border-border bg-card p-3 transition-colors hover:border-control data-open:border-accent ${canEdit ? "lg:cursor-grab lg:active:cursor-grabbing" : ""}`}
    >
      <button type="button" onClick={() => onOpen(task.id)} className="block min-h-11 w-full touch-manipulation text-left after:absolute after:inset-0 hover:text-accent">
        <span className="line-clamp-2 font-medium leading-snug wrap-anywhere lg:text-sm">{task.title}</span>
        {place && <span className="mt-0.5 block truncate text-xs text-muted">{place}</span>}
      </button>
      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
        <DueLabel task={task} today={today} />
        {task.priority === "urgent" && <span className="font-semibold text-(--status-red-fg)">ด่วน</span>}
        {Boolean(task.checklist_total) && <span className="inline-flex items-center gap-1 tabular-nums" title="รายการตรวจ"><ListChecks size={14} aria-hidden /><span className="sr-only">รายการตรวจ</span>{task.checklist_done}/{task.checklist_total}</span>}
        {Boolean(task.attachment_count) && <span className="inline-flex items-center gap-1 tabular-nums" title="ไฟล์แนบ"><Paperclip size={14} aria-hidden /><span className="sr-only">ไฟล์แนบ</span>{task.attachment_count}</span>}
      </div>
      <div className="mt-2 flex items-center gap-2">
        {task.assignee
          ? <span title={task.assignee.display_name} className="flex min-w-0 items-center gap-1.5 text-xs text-muted"><Avatar name={task.assignee.display_name} src={task.assignee.avatar_url} size="xs" /><span className="truncate">{task.assignee.display_name}</span></span>
          : <span className="text-xs text-muted">ยังไม่มีผู้รับผิดชอบ</span>}
        {canEdit && (
          <span className="relative z-10 ml-auto flex shrink-0 items-center gap-1">
            <button type="button" aria-haspopup="dialog" aria-label={`ย้ายขั้น: ${task.title}`} onClick={(event) => setMenuAt(event.currentTarget.getBoundingClientRect())} className="flex size-11 touch-manipulation items-center justify-center rounded-lg hover:bg-surface-raised lg:size-8"><StageRing status={task.status} /></button>
            <NextStepButton task={task} onNext={onMove} />
          </span>
        )}
      </div>
      {menuAt && <StageMenu task={task} at={menuAt} onClose={() => setMenuAt(null)} onPick={(to) => onMove(task, to)} />}
    </article>
  );
}

/** กระดาน 4 ช่อง เลื่อนแยกกัน · จอคอมลากได้ มือถือดูทีละช่อง ปัดหรือแตะแท็บ */
export function TaskBoard({ tasks, titles, today, canEdit, openId, onOpen, onMove, onShowDone }: {
  tasks: Task[];
  titles: Map<string, string>;
  today: string;
  canEdit: boolean;
  openId: string | null;
  onOpen: (id: string) => void;
  onMove: (task: Task, to: TaskStatus) => void;
  onShowDone: () => void;
}) {
  const [over, setOver] = useState<string | null>(null);
  const [shownKey, setShownKey] = useState<TaskColumnKey>("todo");
  const trackRef = useRef<HTMLDivElement>(null);
  const columns = TASK_COLUMNS.map((column) => ({ ...column, items: tasks.filter((task) => columnOf(task.status).key === column.key) }));

  function show(key: TaskColumnKey) {
    const track = trackRef.current;
    track?.scrollTo({ left: track.clientWidth * TASK_COLUMNS.findIndex((column) => column.key === key), behavior: "smooth" });
  }

  return (
    <div className="flex h-[calc(100dvh-13rem-var(--tabs-space))] min-h-80 flex-col gap-3 lg:h-[calc(100dvh-7rem)]">
      <div className="lg:hidden">
        <SegmentedTabs<TaskColumnKey> label="เลือกขั้นงาน" active={shownKey} onChange={show} tabs={columns.map((column) => ({ key: column.key, label: column.label, count: column.items.length }))} />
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
              className={`flex w-full shrink-0 snap-center flex-col transition-colors max-lg:px-4 lg:min-h-0 lg:w-auto lg:rounded-xl ${over === column.key ? "bg-accent-soft" : "lg:bg-surface-raised"}`}
            >
              <h2 className="flex shrink-0 items-center gap-2 px-3 pb-1 pt-3 text-sm font-semibold max-lg:sr-only"><StageRing status={column.to} size={18} />{column.label}<span className="font-normal tabular-nums text-muted">{column.items.length}</span></h2>
              <div tabIndex={0} role="group" aria-label={`งาน${column.label}`} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain max-lg:pb-24 lg:p-2">
                {shown.map((task) => (
                  <BoardCard key={task.id} task={task} parentTitle={task.parent_id ? titles.get(task.parent_id) : undefined} today={today} canEdit={canEdit} selected={openId === task.id} onOpen={onOpen} onMove={onMove} onDragEnd={() => setOver(null)} />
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
