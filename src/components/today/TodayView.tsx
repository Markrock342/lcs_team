"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ArrowRight, Bell, CalendarDays, CheckCircle2, ChevronDown, FileText, Handshake, MessageCircle, Plus } from "lucide-react";
import { Avatar, Card, CardHeader, ErrorState, buttonClass } from "@/components/ui";
import { PageHeader, PageShell } from "@/components/mobile-ui";
import { useWide } from "@/hooks/useWide";
import { ListSkeleton, Skeleton } from "@/components/Skeleton";
import { StageBar, StageRing, countStages } from "@/components/StageRing";
import { useRole } from "@/components/RoleProvider";
import { TaskCreate } from "@/components/tasks/TaskCreate";
import { TaskPanel } from "@/components/tasks/TaskPanel";
import { NextStepButton, TaskRow, TaskSheet } from "@/components/tasks/TaskRow";
import { useOpenTask } from "@/components/tasks/use-open-task";
import { useTasks } from "@/components/tasks/use-tasks";
import { useData } from "@/lib/data/use-data";
import { workloads, type Workload } from "@/lib/tasks/calendar";
import { firstThing, myDay, toReview, type FollowUp } from "@/lib/tasks/today";
import { NO_ASSIGNEE, dueText } from "@/lib/tasks/rules";
import { thaiDay } from "@/lib/thai-date";
import type { Profile, Task, TaskStatus } from "@/lib/types";

const SHOWN = 8;
const FOLLOW_SHOWN = 5;
const FOLLOW_ICON = { chat: MessageCircle, deal: Handshake, prospect: Handshake, invoice: FileText, notice: Bell } as const;
const BLEED = "max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!";
const LONG_DAY = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", weekday: "long", day: "numeric", month: "long" });

type Count = { label: string; count: number; href: string; icon: typeof Bell };

/** ตัวเลขของวันนี้ แตะแล้วไปรายการนั้น */
function DayCounts({ items, onNavy = false }: { items: Count[]; onNavy?: boolean }) {
  return (
    <ul aria-label="สรุปวันนี้" className={onNavy ? "grid grid-cols-4 divide-x divide-rail-line" : "flex items-center gap-1"}>
      {items.map(({ label, count, href, icon: Icon }) => (
        <li key={label} className="min-w-0">
          <Link
            href={href}
            className={onNavy
              ? "flex min-h-14 flex-col items-center justify-center rounded-lg px-1 text-rail-muted active:bg-rail-hover"
              : `flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-sm hover:bg-card-hover ${count ? "" : "text-muted"}`}
          >
            {!onNavy && <Icon size={16} aria-hidden className="text-muted" />}
            <span className={onNavy ? "text-lg font-semibold tabular-nums text-rail-fg" : "order-last font-semibold tabular-nums"}>{count > 99 ? "99+" : count}</span>
            <span className={onNavy ? "max-w-full truncate text-xs" : ""}>{label}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** สิ่งเดียวที่ควรทำก่อน เป็นจุดเด่นเดียวของหน้า บนพื้นกรม */
function FirstThing({ thing, today, canEdit, onOpen, onNext }: { thing: NonNullable<ReturnType<typeof firstThing>>; today: string; canEdit: boolean; onOpen: (id: string) => void; onNext: (task: Task, to: TaskStatus) => void }) {
  const task = thing.type === "task" ? thing.task : null;
  const item = thing.type === "follow" ? thing.item : null;
  const Icon = item ? FOLLOW_ICON[item.kind] : null;
  const details = task
    ? [dueText(task, today)?.text, task.client?.name, task.status === "review" && task.assignee ? `จาก ${task.assignee.display_name}` : null].filter(Boolean).join(" · ")
    : item?.detail;
  const main = "inline-flex min-h-12 touch-manipulation items-center justify-center gap-2 rounded-lg bg-rail-fg px-5 font-semibold text-rail hover:bg-(--badge) max-sm:flex-1 lg:min-h-11 lg:text-sm";
  return (
    <section aria-label="ทำสิ่งนี้ก่อน" className="on-rail flex flex-wrap items-center gap-x-5 gap-y-4 rounded-2xl bg-rail p-5 text-rail-muted max-lg:-mx-4 max-lg:-mt-4 max-lg:rounded-none max-lg:border-t max-lg:border-rail-line max-lg:px-4 lg:px-6">
      <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-rail-hover max-sm:size-12">{task ? <StageRing status={task.status} size={32} onNavy /> : Icon && <Icon size={24} aria-hidden className="text-rail-fg" />}</span>
      <div className="min-w-0 flex-1 basis-56">
        <p className="text-sm">ทำสิ่งนี้ก่อน เพราะ{thing.why}</p>
        <h2 className="mt-0.5 line-clamp-2 text-xl font-semibold leading-snug text-rail-fg wrap-anywhere">{task?.title ?? item?.title}</h2>
        {details && <p className="mt-0.5 truncate text-sm">{details}</p>}
      </div>
      <div className="flex gap-2 max-sm:w-full">
        {task && canEdit && <NextStepButton task={task} onNext={onNext} className="min-h-12! border-rail-line! bg-transparent! px-5! text-rail-fg! hover:bg-rail-hover! max-sm:flex-1 lg:min-h-11! [&_svg]:hidden" />}
        {task
          ? <button type="button" onClick={() => onOpen(task.id)} className={main}>เปิดงาน <ArrowRight size={17} aria-hidden /></button>
          : item && <Link href={item.href} className={main}>{item.action} <ArrowRight size={17} aria-hidden /></Link>}
      </div>
    </section>
  );
}

function FollowRow({ item }: { item: FollowUp }) {
  const Icon = FOLLOW_ICON[item.kind];
  return (
    <li>
      <Link href={item.href} className="group flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-card-hover lg:min-h-13">
        <Icon size={17} aria-hidden className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium group-hover:text-accent lg:text-sm">{item.title}</span>
          <span className={`block truncate text-xs ${item.late ? "font-medium text-(--status-red-fg)" : "text-muted"}`}>{item.detail}</span>
        </span>
        <span className="shrink-0 text-sm font-medium text-accent">{item.action}</span>
      </Link>
    </li>
  );
}

function FollowList({ title, items }: { title: string; items: FollowUp[] }) {
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  return (
    <Card className="overflow-clip">
      <CardHeader title={title} action={<span className="text-sm tabular-nums text-muted">{items.length}</span>} />
      <ul className="divide-y divide-border">{(all ? items : items.slice(0, FOLLOW_SHOWN)).map((item) => <FollowRow key={item.id} item={item} />)}</ul>
      {!all && items.length > FOLLOW_SHOWN && <button type="button" onClick={() => setAll(true)} className="flex min-h-11 w-full items-center justify-center border-t border-border text-sm font-medium text-accent hover:bg-card-hover">ดูทั้งหมด {items.length} รายการ</button>}
    </Card>
  );
}

/** มือถือพับไว้ก่อน งานของตัวเองสำคัญกว่า */
function TeamCard({ team, profiles }: { team: Workload[]; profiles: Profile[] }) {
  const wide = useWide("(min-width: 64rem)");
  const [open, setOpen] = useState(false);
  const shown = wide || open;
  return (
    <Card className="overflow-clip">
      {wide ? (
        <CardHeader title="สรุปทีม" action={<Link href="/schedule?view=people" className="inline-flex min-h-8 items-center text-sm font-medium text-accent hover:underline">ดูภาระงาน</Link>} />
      ) : (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-13 w-full items-center gap-2 px-4 font-semibold">
          สรุปทีม <span className="flex-1 text-left text-sm font-normal text-muted">{team.length} คนมีงานค้าง</span>
          <ChevronDown size={18} aria-hidden className={`text-muted transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      )}
      {shown && <div className={wide ? "" : "border-t border-border"}><TeamRows team={team} profiles={profiles} /></div>}
    </Card>
  );
}

/** ภาระของแต่ละคน แถบบอกสัดส่วนขั้นงานที่ยังค้าง */
function TeamRows({ team, profiles }: { team: Workload[]; profiles: Profile[] }) {
  return (
    <ul className="divide-y divide-border">
      {team.map((row) => {
        const person = profiles.find((item) => item.id === row.id);
        const name = person?.display_name ?? "ยังไม่มีผู้รับผิดชอบ";
        return (
          <li key={row.id ?? "none"}>
            <Link href={`/tasks?assignee=${row.id ?? NO_ASSIGNEE}`} className="group flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-card-hover">
              <Avatar name={name} src={person?.avatar_url} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate font-medium group-hover:text-accent">{name}</span>
                  <span className="shrink-0 text-xs text-muted">{row.late > 0 && <span className="font-semibold text-(--status-red-fg)">เลย {row.late} · </span>}ค้าง {row.open.length}</span>
                </span>
                <StageBar counts={countStages(row.open)} className="mt-1.5 h-1.5!" />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function TodayView() {
  const { isAdmin, role } = useRole();
  const api = useTasks();
  const queue = useData<{ items: FollowUp[] }>("/api/neon/today");
  const panel = useOpenTask();
  const [creating, setCreating] = useState(false);
  const today = thaiDay();
  const leadsTeam = isAdmin || role === "pm";

  const mine = myDay(api.tasks, api.userId, today);
  const review = toReview(api.tasks, api.userId, leadsTeam);
  const follow = queue.data?.items ?? [];
  const messages = follow.filter((item) => item.kind === "chat");
  const others = follow.filter((item) => item.kind !== "chat").sort((a, b) => Number(b.late) - Number(a.late));
  const loading = api.loading || queue.loading;
  const first = loading ? null : firstThing(mine, review, follow, today);
  const rest = (tasks: Task[]) => tasks.filter((task) => !(first?.type === "task" && first.task.id === task.id));
  const myRest = rest(mine);
  const reviewRest = rest(review);
  const team = leadsTeam ? workloads(api.tasks, api.people.map((person) => person.id), today).filter((row) => row.open.length) : [];
  const next = (task: Task, to: TaskStatus) => void api.changeStatus(task, to);
  const rowActions = { today, canEdit: api.canEdit, onOpen: panel.open, onNext: next };
  const failed = api.error && !api.tasks.length ? { message: api.error.message, retry: api.reload } : queue.error && !queue.data ? { message: queue.error.message, retry: queue.reload } : null;
  const side = follow.length > 0;
  const calm = !loading && !failed && !first && !follow.length;

  const titleOf = (id: string | null) => (id ? api.tasks.find((row) => row.id === id)?.title : undefined);
  const dueCounts = { late: mine.filter((task) => task.due_date && task.due_date < today).length, now: mine.filter((task) => task.due_date === today).length };
  const counts: Count[] = [
    { label: "เลยกำหนด", count: dueCounts.late, href: "/tasks", icon: AlertTriangle },
    { label: "ส่งวันนี้", count: dueCounts.now, href: "/tasks", icon: CalendarDays },
    { label: "รอฉันตรวจ", count: review.length, href: "/tasks?status=review", icon: CheckCircle2 },
    { label: "ไม่ได้อ่าน", count: messages.length, href: "/chat", icon: MessageCircle },
  ];

  const taskSection = (title: string, tasks: Task[], more: { href: string; label: string }, own = false) => tasks.length > 0 && (
    <TaskSheet className={BLEED}>
      <CardHeader title={title} action={<Link href={more.href} className="inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline lg:min-h-8">{more.label}</Link>} />
      <ul className="divide-y divide-border">
        {tasks.slice(0, SHOWN).map((task) => <TaskRow key={task.id} task={task} parentTitle={titleOf(task.parent_id)} mine={own} {...rowActions} />)}
      </ul>
    </TaskSheet>
  );

  return (
    <PageShell>
      <PageHeader
        title="วันนี้"
        description={LONG_DAY.format(new Date())}
        tools={!loading && !failed && <DayCounts items={counts} />}
        toolsClosed
        primary={api.canEdit && { label: "สร้างงาน", icon: <Plus size={20} />, onClick: () => setCreating(true) }}
      />

      {/* มือถือ: หัวกรมต่อจากแถบบน มีวันที่และตัวเลขที่กดได้ */}
      <div className="on-rail -mx-4 -mt-4 bg-rail px-4 pb-3 text-rail-muted lg:hidden">
        <p className="pb-2 text-sm">{LONG_DAY.format(new Date())}</p>
        {loading ? <Skeleton className="h-14 w-full bg-rail-hover!" /> : !failed && <DayCounts items={counts} onNavy />}
      </div>

      {failed && <ErrorState title="โหลดข้อมูลบางส่วนไม่สำเร็จ" description={failed.message} onRetry={() => void failed.retry()} />}
      {loading && <><Skeleton className="h-28 w-full" /><ListSkeleton rows={6} label="กำลังโหลดวันนี้" /></>}

      {first && <FirstThing thing={first} today={today} canEdit={api.canEdit} onOpen={panel.open} onNext={next} />}
      {calm && (
        <section className="ticket-card flex flex-wrap items-center gap-4 p-5">
          <StageRing status="done" size={40} />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">วันนี้ไม่มีอะไรค้าง</h2>
            <p className="text-sm text-muted">เลือกงานถัดไปจากรายการของทีมได้เลย</p>
          </div>
          <Link href="/tasks?status=pending" className={buttonClass("secondary")}>ดูงานที่ต้องทำ <ArrowRight size={16} aria-hidden /></Link>
        </section>
      )}

      {!loading && (
        <div className={`grid items-start gap-4 lg:gap-6 ${side || team.length ? "lg:grid-cols-[minmax(0,1fr)_22.5rem]" : ""} ${side && team.length ? "min-[110rem]:grid-cols-[minmax(0,1fr)_22.5rem_20rem]" : ""}`}>
          <div className="min-w-0 space-y-4 lg:space-y-6">
            {taskSection("งานของฉัน", myRest, { href: "/tasks", label: myRest.length > SHOWN ? `ดูทั้งหมด ${mine.length}` : "ดูงานทั้งหมด" }, true)}
            {taskSection("รอฉันตรวจ", reviewRest, { href: "/tasks?status=review", label: "ดูทั้งหมด" })}
          </div>
          {side && <div className="min-w-0 space-y-4 lg:space-y-6">
            <FollowList title="ข้อความที่ต้องตอบ" items={messages} />
            <FollowList title="ต้องติดตาม" items={others} />
            {team.length > 0 && <div className="min-[110rem]:hidden"><TeamCard team={team} profiles={api.profiles} /></div>}
          </div>}
          {team.length > 0 && <div className={side ? "min-w-0 max-[109.99rem]:hidden" : "min-w-0"}><TeamCard team={team} profiles={api.profiles} /></div>}
        </div>
      )}

      {creating && !api.loading && <TaskCreate api={api} onClose={() => setCreating(false)} />}
      <TaskPanel taskId={panel.openId} api={api} onOpen={panel.open} onClose={panel.close} />
    </PageShell>
  );
}
