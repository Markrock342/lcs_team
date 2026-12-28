"use client";

import { useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { stageIndex } from "@/components/StageRing";
import { monthWeeks, shiftMonth } from "@/lib/tasks/calendar";
import { shiftDay } from "@/lib/thai-date";
import type { Task } from "@/lib/types";
import { WEEKDAYS } from "./MonthCalendar";

const DOTS = ["bg-(--stage-todo)", "bg-(--stage-doing)", "bg-(--stage-review)", "bg-(--stage-done)"];
const DOTS_SHOWN = 3;
const ARROW = "flex size-11 touch-manipulation items-center justify-center rounded-lg text-muted active:bg-surface-raised";

/** มือถือ: แถบ 7 วัน แตะชื่อเดือนเพื่อกางทั้งเดือน จุดบอกว่าวันไหนมีงานต้องส่ง */
export function DayStrip({ day, today, monthName, due, onDay }: { day: string; today: string; monthName: string; due: Map<string, Task[]>; onDay: (day: string) => void }) {
  const [whole, setWhole] = useState(false);
  const month = day.slice(0, 7);
  const weeks = monthWeeks(month);
  const shown = whole ? weeks : weeks.filter((week) => week.includes(day));
  const move = (step: number) => {
    if (!whole) return onDay(shiftDay(day, step * 7));
    const next = shiftMonth(month, step);
    onDay(today.startsWith(next) ? today : `${next}-01`);
  };
  const unit = whole ? "เดือน" : "สัปดาห์";
  return (
    <div className="-mx-4 -mt-4 border-b border-border bg-card px-1 pb-2 lg:hidden" data-content>
      <div className="flex items-center">
        <button type="button" aria-expanded={whole} onClick={() => setWhole(!whole)} className="flex min-h-11 flex-1 touch-manipulation items-center gap-1 px-2 text-left font-semibold">
          <span aria-live="polite">{monthName}</span>
          <ChevronDown size={18} aria-hidden className={`text-muted transition-transform ${whole ? "rotate-180" : ""}`} />
          <span className="sr-only">{whole ? "ย่อเหลือสัปดาห์เดียว" : "กางทั้งเดือน"}</span>
        </button>
        {day !== today && <button type="button" onClick={() => onDay(today)} className="min-h-11 px-3 text-sm font-medium text-accent">กลับวันนี้</button>}
        <button type="button" aria-label={`${unit}ก่อนหน้า`} onClick={() => move(-1)} className={ARROW}><ChevronLeft size={20} aria-hidden /></button>
        <button type="button" aria-label={`${unit}ถัดไป`} onClick={() => move(1)} className={ARROW}><ChevronRight size={20} aria-hidden /></button>
      </div>
      <div aria-hidden className="grid grid-cols-7 text-center text-xs text-muted">{WEEKDAYS.map((name) => <span key={name}>{name}</span>)}</div>
      {shown.map((week) => (
        <div key={week[0]} className="grid grid-cols-7">
          {week.map((date) => {
            const tasks = due.get(date) ?? [];
            const active = date === day;
            return (
              <button
                key={date}
                type="button"
                aria-pressed={active}
                aria-label={`วันที่ ${Number(date.slice(8))}${date === today ? " วันนี้" : ""}${tasks.length ? ` ต้องส่ง ${tasks.length} งาน` : ""}`}
                onClick={() => onDay(date)}
                className="flex min-h-12 touch-manipulation flex-col items-center justify-center gap-1"
              >
                <span className={`flex size-8 items-center justify-center rounded-full tabular-nums ${active ? "bg-accent font-semibold text-on-accent" : date === today ? "font-semibold text-accent" : date.startsWith(month) ? "" : "text-muted"}`}>{Number(date.slice(8))}</span>
                <span className="flex h-1.5 gap-0.5">{tasks.slice(0, DOTS_SHOWN).map((task) => <span key={task.id} className={`size-1.5 rounded-full ${DOTS[stageIndex(task.status)]}`} />)}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
