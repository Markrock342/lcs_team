"use client";

import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Avatar, Button, Card, ErrorState, Select } from "@/components/ui";
import { PageHeader, PageShell, SegmentedTabs } from "@/components/mobile-ui";
import { ListSkeleton } from "@/components/Skeleton";
import { StageBar, countStages } from "@/components/StageRing";
import { TaskPanel } from "@/components/tasks/TaskPanel";
import { TaskRow, TaskSheet } from "@/components/tasks/TaskRow";
import { useOpenTask } from "@/components/tasks/use-open-task";
import { useTasks } from "@/components/tasks/use-tasks";
import { agenda, dayTasks, shiftMonth, taskRange, workloads } from "@/lib/tasks/calendar";
import { NO_ASSIGNEE, sharedTaskIds } from "@/lib/tasks/rules";
import { shiftDay, thaiDay } from "@/lib/thai-date";
import type { Task, TaskStatus } from "@/lib/types";
import { DayStrip } from "./DayStrip";
import { MonthCalendar } from "./MonthCalendar";

const MONTH_NAME = new Intl.DateTimeFormat("th-TH", { timeZone: "UTC", month: "long", year: "numeric" });
const DAY_NAME = new Intl.DateTimeFormat("th-TH", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const TODAY_NAME = new Intl.DateTimeFormat("th-TH", { timeZone: "UTC", day: "numeric", month: "long" });
const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
const PEOPLE_SHOWN = 5;
const AHEAD_DAYS = 14;
const BLEED = "max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!";

export function ScheduleView() {
  const params = useSearchParams();
  const api = useTasks();
  const panel = useOpenTask();
  const today = thaiDay();
  const [view, setView] = useState<"month" | "people">(params.get("view") === "people" ? "people" : "month");
  // วันที่เลือกบอกเดือนที่แสดงด้วย จอคอมและมือถือจึงตรงกันเสมอ
  const [day, setDay] = useState(today);
  const [person, setPerson] = useState("");
  const month = day.slice(0, 7);
  const monthName = MONTH_NAME.format(asDate(`${month}-01`));
  const goMonth = (step: number) => { const next = shiftMonth(month, step); setDay(today.startsWith(next) ? today : `${next}-01`); };

  const shared = sharedTaskIds(api.tasks);
  const open = api.tasks.filter((task) => task.status !== "done" && (!person || (person === NO_ASSIGNEE ? !task.assigned_to && !shared.has(task.id) : task.assigned_to === person)));
  const rowActions = { today, canEdit: api.canEdit, onOpen: panel.open, onNext: (task: Task, to: TaskStatus) => void api.changeStatus(task, to) };
  const due = new Map([-1, 0, 1].flatMap((step) => agenda(open, shiftMonth(month, step))).map((group) => [group.day, group.tasks]));
  const { dueToday, running } = dayTasks(open, day);
  const undated = open.filter((task) => !taskRange(task));
  const late = open.filter((task) => task.due_date && task.due_date < today).sort((a, b) => b.due_date!.localeCompare(a.due_date!));
  const ahead = [...due].filter(([date]) => date > day && date <= shiftDay(day, AHEAD_DAYS)).sort(([a], [b]) => a.localeCompare(b));
  const people = workloads(api.tasks, api.people.map((item) => item.id), today).filter((row) => row.id !== null || row.open.length);
  const busiest = Math.max(1, ...people.map((row) => row.open.length));

  const list = (tasks: Task[]) => <ul className="divide-y divide-border">{tasks.map((task) => <TaskRow key={task.id} task={task} {...rowActions} />)}</ul>;
  const folded = (title: string, tasks: Task[], { red = false, opened = false } = {}) => tasks.length > 0 && (
    <details key={`${title}${day}`} open={opened} className={`group @container overflow-clip rounded-2xl border border-border bg-card ${BLEED}`}>
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-4 font-semibold">
        <span className={red ? "text-(--status-red-fg)" : ""}>{title}</span><span className="flex-1 text-sm font-normal tabular-nums text-muted">{tasks.length} งาน</span>
        <ChevronDown size={18} aria-hidden className="text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-border">{list(tasks)}</div>
    </details>
  );

  const personSelect = (className: string) => (
    <div className={className}><Select aria-label="ผู้รับผิดชอบ" value={person} onChange={(event) => setPerson(event.target.value)}>
      <option value="">ทุกคน</option>
      <option value={NO_ASSIGNEE}>ยังไม่มีผู้รับผิดชอบ</option>
      {api.people.map((item) => <option key={item.id} value={item.id}>{item.display_name}</option>)}
    </Select></div>
  );

  function monthView() {
    return (
      <>
        <DayStrip day={day} today={today} monthName={monthName} due={due} onDay={setDay} />
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_17rem] lg:gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_24rem]">
          <div className="min-w-0 max-lg:hidden"><MonthCalendar month={month} tasks={open} today={today} selected={day} onOpen={panel.open} onDay={setDay} /></div>
          {/* ตามลงมาด้วย กดวันในสัปดาห์ท้ายเดือนแล้วจึงเห็นรายการเปลี่ยน */}
          <div className="min-w-0 space-y-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto">
            <TaskSheet className={`${BLEED} max-lg:-mt-4 max-lg:border-t-0`}>
              <h2 className="flex min-h-12 items-center gap-2 border-b border-border px-4 font-semibold"><span className="flex-1 truncate">{day === today ? `วันนี้ ${TODAY_NAME.format(asDate(day))}` : DAY_NAME.format(asDate(day))}</span>{dueToday.length > 0 && <span className="text-sm font-normal tabular-nums text-muted">ต้องส่ง {dueToday.length} งาน</span>}</h2>
              {dueToday.length > 0 && list(dueToday)}
              {!dueToday.length && <p className="px-4 py-3 text-sm text-muted">ไม่มีงานที่ต้องส่ง{day === today ? "วันนี้" : "วันนั้น"}</p>}
            </TaskSheet>
            {day === today && folded("เลยกำหนด", late, { red: true })}
            {folded("อยู่ระหว่างทำ", running, { opened: day !== today || !dueToday.length })}
            {ahead.length > 0 && (
              <TaskSheet className={`${BLEED} lg:hidden`}>
                {ahead.map(([date, tasks]) => (
                  <section key={date} aria-label={DAY_NAME.format(asDate(date))} className="border-border not-first:border-t">
                    <h2 className="border-b border-border bg-surface-soft px-4 py-1.5 text-sm font-medium">{DAY_NAME.format(asDate(date))}</h2>
                    {list(tasks)}
                  </section>
                ))}
              </TaskSheet>
            )}
            {folded("ยังไม่มีกำหนด", undated)}
          </div>
        </div>
      </>
    );
  }

  function peopleView() {
    return (
      <div className="grid items-start gap-4 md:grid-cols-2 lg:gap-6 xl:grid-cols-3 min-[110rem]:grid-cols-4">
        {people.map((row) => {
          const profile = api.profiles.find((item) => item.id === row.id);
          const name = profile?.display_name ?? "ยังไม่มีผู้รับผิดชอบ";
          return (
            <Card key={row.id ?? "none"} className="overflow-clip max-md:-mx-4 max-md:rounded-none! max-md:border-x-0!">
              <header className="space-y-3 p-4">
                <div className="flex items-center gap-3">
                  <Avatar name={name} src={profile?.avatar_url} />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-semibold">{name}</h2>
                    <p className="truncate text-sm text-muted">{row.open.length ? <>{row.late > 0 && <span className="font-semibold text-(--status-red-fg)">เลยกำหนด {row.late} · </span>}ส่งใน 7 วัน {row.week} · รอตรวจ {row.review}</> : "ว่างอยู่"}</p>
                  </div>
                  <span className="text-2xl font-semibold tabular-nums" aria-label={`ค้าง ${row.open.length} งาน`}>{row.open.length}</span>
                </div>
                {/* ยาวตามจำนวนงานเทียบกับคนที่งานมากที่สุด */}
                {row.open.length > 0 && <div style={{ width: `${Math.max(8, (row.open.length / busiest) * 100)}%` }}><StageBar counts={countStages(row.open)} /></div>}
              </header>
              {row.open.length > 0 && <ul className="@container divide-y divide-border border-t border-border">{row.open.slice(0, PEOPLE_SHOWN).map((task) => <TaskRow key={task.id} task={task} mine {...rowActions} />)}</ul>}
              {row.open.length > PEOPLE_SHOWN && <Link href={`/tasks?assignee=${row.id ?? NO_ASSIGNEE}`} className="flex min-h-11 items-center justify-center border-t border-border text-sm font-medium text-accent hover:bg-card-hover">ดูทั้งหมด {row.open.length} งาน</Link>}
            </Card>
          );
        })}
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title="ตารางงาน"
        tabs={
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1"><SegmentedTabs label="มุมมองตารางงาน" active={view} onChange={setView} tabs={[{ key: "month", label: "ปฏิทิน" }, { key: "people", label: "ภาระคน" }]} /></div>
            {view === "month" && personSelect("w-36 shrink-0 lg:hidden")}
          </div>
        }
        tools={view === "month" && <>
          <div className="mr-auto flex items-center gap-1">
            <Button variant="ghost" aria-label="เดือนก่อนหน้า" onClick={() => goMonth(-1)}><ChevronLeft size={19} aria-hidden /></Button>
            <h2 aria-live="polite" className="min-w-36 text-center font-semibold">{monthName}</h2>
            <Button variant="ghost" aria-label="เดือนถัดไป" onClick={() => goMonth(1)}><ChevronRight size={19} aria-hidden /></Button>
            {day !== today && <Button variant="ghost" className="text-accent" onClick={() => setDay(today)}>กลับวันนี้</Button>}
          </div>
          {personSelect("w-52")}
        </>}
        toolsClosed
      />
      {api.loading ? <ListSkeleton rows={6} label="กำลังโหลดตารางงาน" />
        : api.error && !api.tasks.length ? <ErrorState title="โหลดตารางงานไม่สำเร็จ" description={api.error.message} onRetry={() => void api.reload()} />
          : view === "people" ? peopleView() : monthView()}
      <TaskPanel taskId={panel.openId} api={api} onOpen={panel.open} onClose={panel.close} />
    </PageShell>
  );
}
