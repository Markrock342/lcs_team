"use client";

import { dueGroup } from "@/lib/tasks/rules";
import { monthWeeks, weekBars } from "@/lib/tasks/calendar";
import { TASK_STATUS_COLORS } from "@/lib/constants";
import type { Task } from "@/lib/types";

const DAYS = ["จ", "อ", "พ", "พฤ", "ศ", "ส", "อา"];
const LANES = 4;
const LANE_HEIGHT = 30;

/** สีแถบบอกสถานะ งานเลยกำหนดเป็นสีแดง */
export function barTone(task: Task, today: string) {
  return task.status !== "done" && dueGroup(task.due_date, today) === "overdue" ? "status-red" : TASK_STATUS_COLORS[task.status];
}

export function MonthCalendar({ month, tasks, today, onOpen, onDay }: { month: string; tasks: Task[]; today: string; onOpen: (id: string) => void; onDay: (day: string) => void }) {
  return (
    <div className="ticket-card overflow-hidden">
      <div className="grid grid-cols-7 border-b border-border bg-surface-soft">
        {DAYS.map((day) => <div key={day} className="py-2.5 text-center text-sm font-semibold text-muted">{day}</div>)}
      </div>
      {monthWeeks(month).map((week) => {
        const { bars, more } = weekBars(tasks, week, LANES);
        const lanes = Math.max(1, ...bars.map((bar) => bar.lane + 1));
        return (
          <div key={week[0]} className="relative border-b border-border last:border-b-0" style={{ minHeight: 44 + lanes * LANE_HEIGHT + (more.some(Boolean) ? 28 : 8) }}>
            <div className="absolute inset-0 grid grid-cols-7">
              {week.map((day, index) => (
                <div key={day} className={`flex flex-col justify-between border-r border-border/60 last:border-r-0 ${day.startsWith(month) ? "" : "bg-surface-soft/60"}`}>
                  <span className={`m-1.5 flex size-7 items-center justify-center self-end rounded-full text-sm tabular-nums ${day === today ? "bg-accent font-semibold text-on-accent" : day.startsWith(month) ? "" : "text-muted"}`}>{Number(day.slice(8))}</span>
                  {more[index] > 0 && <button type="button" onClick={() => onDay(day)} className="relative z-10 min-h-7 w-full truncate px-1 text-xs font-semibold text-accent hover:underline">อีก {more[index]} งาน</button>}
                </div>
              ))}
            </div>
            {bars.map((bar) => (
              <button
                key={bar.task.id}
                type="button"
                onClick={() => onOpen(bar.task.id)}
                title={[bar.task.title, bar.task.assignee?.display_name, bar.task.client?.name].filter(Boolean).join(" · ")}
                className={`absolute flex h-[26px] items-center overflow-hidden px-2 text-left text-xs font-semibold transition-transform hover:z-10 hover:-translate-y-px ${barTone(bar.task, today)} ${bar.before ? "rounded-l-none" : "rounded-l-lg"} ${bar.after ? "rounded-r-none" : "rounded-r-lg"}`}
                style={{ left: `calc(${(bar.column / 7) * 100}% + ${bar.before ? 0 : 3}px)`, width: `calc(${(bar.span / 7) * 100}% - ${(bar.before ? 0 : 3) + (bar.after ? 0 : 3)}px)`, top: 40 + bar.lane * LANE_HEIGHT }}
              >
                <span className="truncate">{bar.task.title}</span>
              </button>
            ))}
          </div>
        );
      })}
    </div>
  );
}
