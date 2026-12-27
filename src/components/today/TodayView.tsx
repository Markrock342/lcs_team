"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, CheckCircle2, ClipboardCheck, FileText, Handshake, Bell, MessageCircle, Plus, UsersRound } from "lucide-react";
import { Avatar, Button, Card, CardHeader, ErrorState } from "@/components/ui";
import { PageHeader, PageShell } from "@/components/mobile-ui";
import { ListSkeleton, Skeleton } from "@/components/Skeleton";
import { useRole } from "@/components/RoleProvider";
import { TaskCreate } from "@/components/tasks/TaskCreate";
import { TaskPanel } from "@/components/tasks/TaskPanel";
import { DueLabel, NextStepButton, TaskRow } from "@/components/tasks/TaskRow";
import { useOpenTask } from "@/components/tasks/use-open-task";
import { useTasks } from "@/components/tasks/use-tasks";
import { useData } from "@/lib/data/use-data";
import { workloads } from "@/lib/tasks/calendar";
import { firstThing, myDay, toReview, type FollowUp } from "@/lib/tasks/today";
import { NO_ASSIGNEE } from "@/lib/tasks/rules";
import { thaiDay } from "@/lib/thai-date";
import type { Task, TaskStatus } from "@/lib/types";

const SHOWN = 6;
const FOLLOW_ICON = { chat: MessageCircle, deal: Handshake, prospect: Handshake, invoice: FileText, notice: Bell } as const;
const LONG_DAY = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", weekday: "long", day: "numeric", month: "long" });

/** สิ่งเดียวที่ควรทำก่อน เด่นที่สุดในหน้า */
function FirstCard({ thing, today, canEdit, onOpen, onNext }: { thing: NonNullable<ReturnType<typeof firstThing>>; today: string; canEdit: boolean; onOpen: (id: string) => void; onNext: (task: Task, to: TaskStatus) => void }) {
  const title = thing.type === "task" ? thing.task.title : thing.item.title;
  return (
    <section aria-label="ทำสิ่งนี้ก่อน" data-tone="today" className="first-card p-4 sm:p-6">
      <p className="text-sm font-semibold text-(--tone)">ทำสิ่งนี้ก่อน · {thing.why}</p>
      <h2 className="mt-1 text-xl font-semibold leading-snug wrap-anywhere sm:text-2xl">{title}</h2>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
        {thing.type === "task" ? (
          <>
            <DueLabel task={thing.task} today={today} />
            {thing.task.client?.name && <span>{thing.task.client.name}</span>}
            {thing.task.status === "review" && thing.task.assignee && <span>จาก {thing.task.assignee.display_name}</span>}
          </>
        ) : <span>{thing.item.detail}</span>}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {thing.type === "task" ? (
          <>
            <Button onClick={() => onOpen(thing.task.id)}>เปิดงาน <ArrowRight size={16} aria-hidden /></Button>
            {canEdit && <NextStepButton task={thing.task} onNext={onNext} />}
          </>
        ) : (
          <Link href={thing.item.href} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent shadow-sm hover:bg-accent-dim">{thing.item.action} <ArrowRight size={16} aria-hidden /></Link>
        )}
      </div>
    </section>
  );
}

function FollowRow({ item }: { item: FollowUp }) {
  const Icon = FOLLOW_ICON[item.kind];
  return (
    <li>
      <Link href={item.href} className="group flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-card-hover">
        <Icon size={18} aria-hidden className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium group-hover:text-accent">{item.title}</span>
          <span className={`block truncate text-sm ${item.late ? "font-medium text-(--status-red-fg)" : "text-muted"}`}>{item.detail}</span>
        </span>
        <span className="shrink-0 text-sm font-semibold text-accent">{item.action}</span>
      </Link>
    </li>
  );
}

function FollowList({ items }: { items: FollowUp[] }) {
  const [all, setAll] = useState(false);
  return (
    <>
      <ul className="divide-y divide-border">{(all ? items : items.slice(0, SHOWN)).map((item) => <FollowRow key={item.id} item={item} />)}</ul>
      {!all && items.length > SHOWN && <button type="button" onClick={() => setAll(true)} className="flex min-h-11 w-full items-center justify-center border-t border-border text-sm font-semibold text-accent hover:bg-card-hover">ดูทั้งหมด {items.length} รายการ</button>}
    </>
  );
}

export function TodayView() {
  const { profile, isAdmin, role } = useRole();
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
  const calm = !loading && !failed && !first && !follow.length;

  const taskSection = (title: string, icon: React.ReactNode, tasks: Task[], more: { href: string; label: string }) => tasks.length > 0 && (
    <Card>
      <CardHeader title={title} icon={icon} action={<Link href={more.href} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">{more.label}</Link>} />
      <ul className="stagger divide-y divide-border">
        {tasks.slice(0, SHOWN).map((task) => <TaskRow key={task.id} task={task} nested parentTitle={task.parent_id ? api.tasks.find((row) => row.id === task.parent_id)?.title : undefined} {...rowActions} />)}
      </ul>
    </Card>
  );

  return (
    <PageShell>
      <PageHeader
        title="วันนี้"
        description={`${LONG_DAY.format(new Date())}${profile ? ` · ${profile.display_name}` : ""}`}
        action={api.canEdit ? <Button variant="secondary" onClick={() => setCreating(true)}><Plus size={18} /> สร้างงาน</Button> : undefined}
      />

      {failed && <ErrorState title="โหลดข้อมูลบางส่วนไม่สำเร็จ" description={failed.message} onRetry={() => void failed.retry()} />}
      {loading && <><Skeleton className="h-40 w-full" /><ListSkeleton rows={4} label="กำลังโหลดวันนี้" /></>}

      {first && <FirstCard thing={first} today={today} canEdit={api.canEdit} onOpen={panel.open} onNext={next} />}
      {calm && (
        <section data-tone="today" className="first-card flex flex-wrap items-center gap-4 p-5 sm:p-6">
          <CheckCircle2 size={30} aria-hidden className="shrink-0 text-(--status-green-fg)" />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold">วันนี้ไม่มีอะไรค้าง</h2>
            <p className="text-sm text-muted">เลือกงานถัดไปจากรายการของทีมได้เลย</p>
          </div>
          <Link href="/tasks?status=pending" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold hover:bg-card-hover">ดูงานที่ต้องทำ <ArrowRight size={16} aria-hidden /></Link>
        </section>
      )}

      {!loading && (
        <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className="min-w-0 space-y-4 sm:space-y-6">
            {taskSection("งานของฉัน", <CheckCircle2 size={18} aria-hidden className="text-accent" />, myRest, { href: "/tasks", label: myRest.length > SHOWN ? `ดูทั้งหมด ${mine.length}` : "ดูงานทั้งหมด" })}
            {taskSection("รอฉันตรวจ", <ClipboardCheck size={18} aria-hidden className="text-(--status-violet-fg)" />, reviewRest, { href: "/tasks?status=review", label: "ดูทั้งหมด" })}
          </div>
          <div className="min-w-0 space-y-4 sm:space-y-6">
            {messages.length > 0 && (
              <Card>
                <CardHeader title="ข้อความที่ต้องตอบ" icon={<MessageCircle size={18} aria-hidden className="text-accent" />} />
                <FollowList items={messages} />
              </Card>
            )}
            {others.length > 0 && (
              <Card>
                <CardHeader title="ต้องติดตาม" icon={<Bell size={18} aria-hidden className="text-accent" />} />
                <FollowList items={others} />
              </Card>
            )}
          </div>
        </div>
      )}

      {team.length > 0 && (
        <Card>
          <CardHeader title="สรุปทีม" description="งานที่ยังไม่เสร็จของแต่ละคน" icon={<UsersRound size={18} aria-hidden className="text-accent" />} action={<Link href="/schedule?view=people" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">ดูภาระงาน</Link>} />
          <ul className="grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-3">
            {team.map((row) => {
              const person = api.profiles.find((item) => item.id === row.id);
              const name = person?.display_name ?? "ยังไม่มีผู้รับผิดชอบ";
              return (
                <li key={row.id ?? "none"} className="bg-card">
                  <Link href={`/tasks?assignee=${row.id ?? NO_ASSIGNEE}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-card-hover">
                    <Avatar name={name} src={person?.avatar_url} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{name}</span>
                      <span className="block text-sm text-muted">
                        ค้าง {row.open.length}
                        {row.late > 0 && <span className="font-semibold text-(--status-red-fg)"> · เลยกำหนด {row.late}</span>}
                        {row.review > 0 && <span className="font-semibold text-(--status-violet-fg)"> · รอตรวจ {row.review}</span>}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}

      {creating && !api.loading && <TaskCreate api={api} onClose={() => setCreating(false)} />}
      <TaskPanel taskId={panel.openId} api={api} onOpen={panel.open} onClose={panel.close} />
    </PageShell>
  );
}
