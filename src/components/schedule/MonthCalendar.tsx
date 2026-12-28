"use client";

import { AlertTriangle } from "lucide-react";
import { StageLabel, stageIndex } from "@/components/StageRing";
import { monthWeeks, weekBars } from "@/lib/tasks/calendar";
import type { Task } from "@/lib/types";

export const WEEKDAYS = ["จ", "อ", "พ", "พฤ", "ศ", "ส", "อา"];
const LANES = 4;
const LANE_HEIGHT = 28;
const STAGE_TONE = ["status-slate", "status-blue", "status-amber", "status-green"];

const isLate = (task: Task, today: string) => task.status !== "done" && Boolean(task.due_date && task.due_date < today);

/** ปฏิทินทั้งเดือนบนจอคอม สีแถบคือขั้นงาน เลยกำหนดมีไอคอนแดง */
export function MonthCalendar({ month, tasks, today, selected, onOpen, onDay }: { month: string; tasks: Task[]; today: string; selected: string; onOpen: (id: string) => void; onDay: (day: string) => void }) {
  return (
    <div className="flex min-h-[calc(100dvh-7rem)] flex-col overflow-clip rounded-2xl border border-border bg-card">
      <p className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-border px-4 py-2 text-xs text-muted">
        <span>สีแถบคือขั้นของงาน</span>
        {(["pending", "in_progress", "review"] as const).map((status) => <span key={status} className={`rounded-lg px-2 py-0.5 ${STAGE_TONE[stageIndex(status)]}`}><StageLabel status={status} size={13} /></span>)}
        <span className="inline-flex items-center gap-1.5"><AlertTriangle size={13} aria-hidden className="text-(--status-red-fg)" />เลยกำหนด</span>
      </p>
      <div aria-hidden className="grid grid-cols-7 border-b border-border">
        {WEEKDAYS.map((day) => <div key={day} className="py-2 text-center text-xs text-muted">{day}</div>)}
      </div>
      {monthWeeks(month).map((week) => {
        const { bars, more } = weekBars(tasks, week, LANES);
        const lanes = Math.max(1, ...bars.map((bar) => bar.lane + 1));
        const need = 40 + lanes * LANE_HEIGHT + (more.some(Boolean) ? 26 : 6);
        return (
          <div key={week[0]} className="relative border-b border-border last:border-b-0" style={{ flex: `1 0 ${need}px` }}>
            <div className="absolute inset-0 grid grid-cols-7">
              {week.map((day, index) => {
                const inMonth = day.startsWith(month);
                return (
                  <div key={day} className={`flex flex-col justify-between border-r border-border last:border-r-0 ${day === selected ? "bg-accent-soft" : inMonth ? "" : "bg-surface-soft"}`}>
                    <button
                      type="button"
                      aria-label={`ดูงานวันที่ ${Number(day.slice(8))}`}
                      aria-pressed={day === selected}
                      onClick={() => onDay(day)}
                      className={`m-1 flex size-7 items-center justify-center rounded-full text-sm tabular-nums ${day === today ? "bg-accent font-semibold text-on-accent" : `hover:bg-surface-raised ${inMonth ? "" : "text-muted"}`}`}
                    >
                      {Number(day.slice(8))}
                    </button>
                    {more[index] > 0 && <button type="button" onClick={() => onDay(day)} className="relative z-10 min-h-6 w-full truncate px-2 text-left text-xs font-medium text-accent hover:underline">อีก {more[index]} งาน</button>}
                  </div>
                );
              })}
            </div>
            {bars.map((bar) => (
              <button
                key={bar.task.id}
                type="button"
                onClick={() => onOpen(bar.task.id)}
                title={[bar.task.title, bar.task.assignee?.display_name, bar.task.client?.name].filter(Boolean).join(" · ")}
                className={`absolute flex h-6 items-center gap-1 overflow-hidden px-2 text-left text-xs font-medium hover:z-10 hover:underline ${STAGE_TONE[stageIndex(bar.task.status)]} ${bar.before ? "rounded-l-none" : "rounded-l-md"} ${bar.after ? "rounded-r-none" : "rounded-r-md"}`}
                style={{ left: `calc(${(bar.column / 7) * 100}% + ${bar.before ? 0 : 3}px)`, width: `calc(${(bar.span / 7) * 100}% - ${(bar.before ? 0 : 3) + (bar.after ? 0 : 3)}px)`, top: 36 + bar.lane * LANE_HEIGHT }}
              >
                {isLate(bar.task, today) && <><AlertTriangle size={13} aria-hidden className="shrink-0 text-(--status-red-fg)" /><span className="sr-only">เลยกำหนด </span></>}
                <span className="truncate">{bar.task.title}</span>
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}
