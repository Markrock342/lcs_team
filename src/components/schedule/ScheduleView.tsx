"use client";

import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Avatar, Button, Card, EmptyState, ErrorState, Modal } from "@/components/ui";
import { PageHeader, PageShell, SegmentedTabs } from "@/components/mobile-ui";
import { ListSkeleton } from "@/components/Skeleton";
import { TaskPanel } from "@/components/tasks/TaskPanel";
import { TaskRow, TaskSheet } from "@/components/tasks/TaskRow";
import { useOpenTask } from "@/components/tasks/use-open-task";
import { useTasks } from "@/components/tasks/use-tasks";
import { agenda, shiftMonth, taskRange, workloads } from "@/lib/tasks/calendar";
import { NO_ASSIGNEE, sharedTaskIds } from "@/lib/tasks/rules";
import { thaiDay } from "@/lib/thai-date";
import type { Task, TaskStatus } from "@/lib/types";
import { MonthCalendar } from "./MonthCalendar";

const MONTH_NAME = new Intl.DateTimeFormat("th-TH", { timeZone: "UTC", month: "long", year: "numeric" });
const DAY_NAME = new Intl.DateTimeFormat("th-TH", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
const PEOPLE_SHOWN = 5;

export function ScheduleView() {
  const params = useSearchParams();
  const api = useTasks();
  const panel = useOpenTask();
  const today = thaiDay();
  const [view, setView] = useState<"month" | "people">(params.get("view") === "people" ? "people" : "month");
  const [month, setMonth] = useState(today.slice(0, 7));
  const [person, setPerson] = useState("");
  const [day, setDay] = useState<string | null>(null);

  const shared = sharedTaskIds(api.tasks);
  const open = api.tasks.filter((task) => task.status !== "done" && (!person || (person === NO_ASSIGNEE ? !task.assigned_to && !shared.has(task.id) : task.assigned_to === person)));
  const rowActions = { today, canEdit: api.canEdit, onOpen: panel.open, onNext: (task: Task, to: TaskStatus) => void api.changeStatus(task, to) };
  const undated = open.filter((task) => !taskRange(task));
  const days = agenda(open, month);
  const dayTasks = day ? open.filter((task) => { const range = taskRange(task); return range && range.start <= day && range.end >= day; }) : [];
  const past = days.filter((group) => group.day < today);
  const upcoming = days.filter((group) => group.day >= today);
  const daySection = (group: (typeof days)[number]) => (
    <section key={group.day} aria-label={DAY_NAME.format(asDate(group.day))} className="space-y-2">
      <h2 className={`text-sm font-semibold ${group.day === today ? "text-accent" : group.day < today ? "text-(--status-red-fg)" : "text-muted"}`}>{group.day === today && "วันนี้ · "}{DAY_NAME.format(asDate(group.day))}</h2>
      <TaskSheet><ul className="divide-y divide-border">{group.tasks.map((task) => <TaskRow key={task.id} task={task} {...rowActions} />)}</ul></TaskSheet>
    </section>
  );
  const people = workloads(api.tasks, api.people.map((item) => item.id), today).filter((row) => row.id !== null || row.open.length);
  const busiest = Math.max(1, ...people.map((row) => row.open.length));

  function content() {
    if (api.loading) return <ListSkeleton rows={6} label="กำลังโหลดตารางงาน" />;
    if (api.error && !api.tasks.length) return <ErrorState title="โหลดตารางงานไม่สำเร็จ" description={api.error.message} onRetry={() => void api.reload()} />;
    if (view === "people") {
      return (
        <div className="grid items-start gap-3 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
          {people.map((row) => {
            const profile = api.profiles.find((item) => item.id === row.id);
            const name = profile?.display_name ?? "ยังไม่มีผู้รับผิดชอบ";
            return (
              <Card key={row.id ?? "none"} className="overflow-hidden">
                <header className="space-y-2.5 p-4">
                  <div className="flex items-center gap-3">
                    <Avatar name={name} src={profile?.avatar_url} />
                    <div className="min-w-0 flex-1"><h2 className="truncate font-semibold">{name}</h2><p className="text-sm text-muted">{row.open.length ? `ค้าง ${row.open.length} งาน` : "ว่างอยู่"}</p></div>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-soft" aria-hidden>
                    <div className={`h-full rounded-full transition-[width] ${row.late ? "bg-(--status-red-fg)" : "bg-accent"}`} style={{ width: `${(row.open.length / busiest) * 100}%` }} />
                  </div>
                  {row.open.length > 0 && <p className="text-sm text-muted">{row.late > 0 && <span className="font-semibold text-(--status-red-fg)">เลยกำหนด {row.late} · </span>}ส่งใน 7 วัน {row.week} · รอตรวจ {row.review}</p>}
                </header>
                {row.open.length > 0 && <ul className="@container divide-y divide-border border-t border-border">{row.open.slice(0, PEOPLE_SHOWN).map((task) => <TaskRow key={task.id} task={task} {...rowActions} />)}</ul>}
                {row.open.length > PEOPLE_SHOWN && <Link href={`/tasks?assignee=${row.id ?? NO_ASSIGNEE}`} className="flex min-h-11 items-center justify-center border-t border-border text-sm font-semibold text-accent hover:bg-card-hover">ดูทั้งหมด {row.open.length} งาน</Link>}
              </Card>
            );
          })}
        </div>
      );
    }
    return (
      <>
        <div className="max-md:hidden"><MonthCalendar month={month} tasks={open} today={today} onOpen={panel.open} onDay={setDay} /></div>
        <div className="space-y-4 md:hidden">
          {/* ใช้บนมือถือ: เปิดมาเจอวันนี้ก่อน ของที่ผ่านมาแล้วพับไว้ */}
          {past.length > 0 && (
            <details className="ticket-card group" open={!upcoming.length}>
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 font-medium text-(--status-red-fg)">ค้างจากก่อนวันนี้ {past.reduce((sum, group) => sum + group.tasks.length, 0)} งาน<ChevronRight size={18} aria-hidden className="text-muted transition-transform group-open:rotate-90" /></summary>
              <div className="space-y-4 border-t border-border p-3">{past.map(daySection)}</div>
            </details>
          )}
          {upcoming.map(daySection)}
          {!days.length && <EmptyState icon={<CalendarDays size={26} />} title="เดือนนี้ไม่มีงานที่มีกำหนด" description="ใส่กำหนดส่งในงาน แล้วงานจะขึ้นที่นี่" />}
        </div>
        {undated.length > 0 && (
          <details className="ticket-card group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 font-medium">ยังไม่มีกำหนด {undated.length} งาน<ChevronRight size={18} aria-hidden className="text-muted transition-transform group-open:rotate-90" /></summary>
            <ul className="@container divide-y divide-border border-t border-border">{undated.map((task) => <TaskRow key={task.id} task={task} {...rowActions} />)}</ul>
          </details>
        )}
      </>
    );
  }

  return (
    <PageShell>
      <PageHeader title="ตารางงาน" />
      <div className="flex flex-wrap items-center gap-2.5">
        <SegmentedTabs label="มุมมองตารางงาน" active={view} onChange={setView} tabs={[{ key: "month", label: "เดือน" }, { key: "people", label: "ภาระคน" }]} />
        {view === "month" && (
          <>
            <div className="flex items-center gap-1 max-sm:w-full max-sm:justify-between">
              <Button variant="ghost" aria-label="เดือนก่อนหน้า" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronLeft size={19} aria-hidden /></Button>
              <h2 aria-live="polite" className="min-w-36 text-center font-semibold">{MONTH_NAME.format(asDate(`${month}-01`))}</h2>
              <Button variant="ghost" aria-label="เดือนถัดไป" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronRight size={19} aria-hidden /></Button>
            </div>
            {month !== today.slice(0, 7) && <Button variant="secondary" onClick={() => setMonth(today.slice(0, 7))}>กลับเดือนนี้</Button>}
            <select aria-label="ผู้รับผิดชอบ" value={person} onChange={(event) => setPerson(event.target.value)} className="min-h-11 rounded-xl border border-border bg-card px-3 text-base max-sm:w-full sm:ml-auto">
              <option value="">ทุกคน</option>
              <option value={NO_ASSIGNEE}>ยังไม่มีผู้รับผิดชอบ</option>
              {api.people.map((item) => <option key={item.id} value={item.id}>{item.display_name}</option>)}
            </select>
          </>
        )}
      </div>
      {content()}
      <Modal open={Boolean(day)} onClose={() => setDay(null)} title={day ? DAY_NAME.format(asDate(day)) : ""}>
        <ul className="@container -mx-2 divide-y divide-border">{dayTasks.map((task) => <TaskRow key={task.id} task={task} {...rowActions} onOpen={(id) => { setDay(null); panel.open(id); }} />)}</ul>
      </Modal>
      <TaskPanel taskId={panel.openId} api={api} onOpen={panel.open} onClose={panel.close} />
    </PageShell>
  );
}
