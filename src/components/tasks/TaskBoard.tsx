"use client";

import { useState } from "react";
import { Avatar } from "@/components/ui";
import { TASK_COLUMNS } from "@/lib/constants";
import { columnOf } from "@/lib/tasks/rules";
import type { Task, TaskStatus } from "@/lib/types";
import { DueLabel, NextStepButton } from "./TaskRow";

const DONE_SHOWN = 15;

/** กระดาน 4 ช่อง ย้ายด้วยการลากหรือกดปุ่มขั้นถัดไป */
export function TaskBoard({ tasks, titles, today, canEdit, onOpen, onMove, onShowDone }: {
  tasks: Task[];
  titles: Map<string, string>;
  today: string;
  canEdit: boolean;
  onOpen: (id: string) => void;
  onMove: (task: Task, to: TaskStatus) => void;
  onShowDone: () => void;
}) {
  const [over, setOver] = useState<string | null>(null);

  return (
    <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 lg:mx-0 lg:grid lg:grid-cols-4 lg:px-0">
      {TASK_COLUMNS.map((column) => {
        const items = tasks.filter((task) => columnOf(task.status).key === column.key);
        const shown = column.key === "done" ? items.slice(0, DONE_SHOWN) : items;
        return (
          <section
            key={column.key}
            aria-label={`${column.label} ${items.length} งาน`}
            onDragOver={(event) => { if (!canEdit) return; event.preventDefault(); setOver(column.key); }}
            onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null); }}
            onDrop={(event) => {
              event.preventDefault();
              setOver(null);
              const task = tasks.find((row) => row.id === event.dataTransfer.getData("taskId"));
              if (canEdit && task) onMove(task, column.to);
            }}
            className={`flex w-[82vw] max-w-sm shrink-0 snap-start flex-col gap-2.5 rounded-2xl border p-2.5 transition-colors lg:w-auto lg:max-w-none ${over === column.key ? "border-accent bg-accent/8" : "border-transparent bg-surface-soft/60"}`}
          >
            <h2 className="flex items-center justify-between px-1.5 pt-1 text-sm font-semibold">{column.label}<span className="tabular-nums text-muted">{items.length}</span></h2>
            {shown.map((task) => {
              const parentTitle = task.parent_id ? titles.get(task.parent_id) : undefined;
              return (
                <article
                  key={task.id}
                  draggable={canEdit}
                  onDragStart={(event) => { event.dataTransfer.setData("taskId", task.id); event.dataTransfer.effectAllowed = "move"; }}
                  onDragEnd={() => setOver(null)}
                  className={`rounded-xl border border-border bg-card p-3 shadow-(--shadow-card) ${canEdit ? "lg:cursor-grab lg:active:cursor-grabbing" : ""}`}
                >
                  <button type="button" onClick={() => onOpen(task.id)} className="block min-h-11 w-full text-left hover:text-accent">
                    <span className="line-clamp-3 text-[0.9375rem] font-medium leading-snug wrap-anywhere">{task.title}</span>
                    {(parentTitle || task.client?.name) && <span className="mt-0.5 block truncate text-sm text-muted">{parentTitle && parentTitle !== task.title ? parentTitle : task.client?.name}</span>}
                  </button>
                  <div className="mt-2 flex items-center gap-2 text-sm text-muted">
                    {task.assignee && <span title={task.assignee.display_name}><Avatar name={task.assignee.display_name} src={task.assignee.avatar_url} size="sm" /></span>}
                    <DueLabel task={task} today={today} />
                    {canEdit && <NextStepButton task={task} onNext={onMove} className="ml-auto" />}
                  </div>
                </article>
              );
            })}
            {!items.length && <p className="px-2 py-6 text-center text-sm text-muted">ไม่มีงาน</p>}
            {items.length > shown.length && <button type="button" onClick={onShowDone} className="min-h-11 rounded-xl text-sm font-medium text-accent hover:bg-card-hover">ดูงานที่เสร็จทั้งหมด</button>}
          </section>
        );
      })}
    </div>
  );
}
