"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ChevronRight, FolderGit2, GitPullRequest, Link2, RefreshCw } from "lucide-react";
import { Avatar, Button, Card, CardHeader, EmptyState, ErrorState, Select } from "@/components/ui";
import { PageHeader, PageShell } from "@/components/mobile-ui";
import { ListSkeleton } from "@/components/Skeleton";
import { useRole } from "@/components/RoleProvider";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { commitDays, lastMove, openPulls, type CommitItem, type PullItem } from "@/lib/code-activity";
import { timeAgo } from "@/lib/code-tree";
import { useData } from "@/lib/data/use-data";
import type { RepositoryActivity } from "@/lib/github";
import { neonRequest } from "@/lib/neon/client";
import { shiftDay, thaiDay } from "@/lib/thai-date";
import { ConnectRepo } from "./ConnectRepo";

type ActivityData = { activity: RepositoryActivity[]; more: number };
const KEY = "/api/github/workspace?view=activity";
const BLEED = "max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!";
const DAY = new Intl.DateTimeFormat("th-TH", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" });
const DAY_YEAR = new Intl.DateTimeFormat("th-TH", { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
const CLOCK = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", hour: "2-digit", minute: "2-digit" });
const FIRST = 20;
const filesOf = (name: string) => `/code?repo=${encodeURIComponent(name)}`;

function dayName(day: string | null, today: string) {
  if (!day) return "ไม่ทราบวันที่";
  if (day === today) return "วันนี้";
  if (day === shiftDay(today, -1)) return "เมื่อวาน";
  return (day.slice(0, 4) === today.slice(0, 4) ? DAY : DAY_YEAR).format(new Date(`${day}T00:00:00Z`));
}

function Pull({ pull }: { pull: PullItem }) {
  return (
    <li>
      <a href={pull.url} target="_blank" rel="noopener noreferrer" className="group flex min-h-16 items-center gap-3 px-4 py-2.5 hover:bg-card-hover">
        <GitPullRequest size={19} aria-hidden className={`shrink-0 ${pull.draft ? "text-muted" : "text-(--stage-review)"}`} />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 font-medium wrap-anywhere group-hover:text-accent">{pull.title}</span>
          <span className="block truncate text-sm text-muted">{pull.repo.clientName} · {pull.author} · {timeAgo(pull.at)}</span>
        </span>
        <span className="shrink-0 text-sm font-medium text-accent">{pull.draft ? <span className="text-muted">ยังทำไม่เสร็จ</span> : "ตรวจ"}</span>
      </a>
    </li>
  );
}

/** เส้นเวลาของคนแก้โค้ด เวลาอยู่คอลัมน์เดียวกันจึงกวาดตาได้ */
function Commit({ commit }: { commit: CommitItem }) {
  return (
    <li>
      <a href={commit.url} target="_blank" rel="noopener noreferrer" className="group flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-card-hover">
        <span className="w-10 shrink-0 text-sm tabular-nums text-muted">{commit.at ? CLOCK.format(new Date(commit.at)) : ""}</span>
        <Avatar name={commit.author} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 wrap-anywhere group-hover:text-accent lg:text-sm lg:font-medium">{commit.title}</span>
          <span className="block truncate text-sm text-muted lg:text-xs">{commit.author} · {commit.repo.clientName}</span>
        </span>
      </a>
    </li>
  );
}

function Repo({ item }: { item: RepositoryActivity }) {
  const { project } = item;
  const moved = lastMove(item);
  return (
    <li>
      <Link href={filesOf(project.fullName)} aria-label={`ดูไฟล์ของ ${project.clientName}`} className="group flex min-h-14 items-center gap-2.5 px-4 py-2 hover:bg-card-hover">
        <FolderGit2 size={17} aria-hidden className="shrink-0 text-muted group-hover:text-accent" />
        <span className="min-w-0 flex-1"><span className="block truncate font-medium lg:text-sm">{project.clientName}</span><span className="block truncate text-xs text-muted">{project.fullName}</span></span>
        {moved && <span className="shrink-0 text-xs text-muted">{timeAgo(moved)}</span>}
        <ChevronRight size={16} aria-hidden className="shrink-0 text-muted" />
      </Link>
    </li>
  );
}

/** repository ที่อ่านไม่ได้ต้องเห็นก่อน ไม่ให้ดูเหมือนไม่มีงานรอตรวจ */
function Broken({ items }: { items: RepositoryActivity[] }) {
  return (
    <Card className={`overflow-clip max-lg:-mt-4 max-lg:border-t-0! ${BLEED}`}>
      <CardHeader title="อ่านข้อมูลไม่ได้" />
      <ul className="divide-y divide-border">
        {items.map(({ project, error, hint }) => (
          <li key={project.fullName} className="flex gap-3 px-4 py-2.5">
            <AlertTriangle size={18} aria-hidden className="mt-0.5 shrink-0 text-(--status-red-fg)" />
            <div className="min-w-0 wrap-anywhere"><p><span className="font-medium">{project.clientName}</span> <span className="text-sm text-muted">{project.fullName}</span></p><p className="text-sm text-(--status-red-fg)">{error}</p>{hint && <p className="text-sm text-muted">{hint}</p>}</div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function CodeActivity() {
  const { isAdmin } = useRole();
  const { toast } = useActionFeedback();
  const { data, error, loading, reload, patch } = useData<ActivityData>(KEY);
  const [connecting, setConnecting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [picked, setPicked] = useState("");
  const [all, setAll] = useState(false);
  const today = thaiDay();
  const activity = data?.activity ?? [];
  // repo ที่เลือกอาจถูกถอดออกหลังโหลดใหม่
  const only = activity.length === 1 ? activity[0] : activity.find((item) => item.project.fullName === picked);
  const shown = only ? [only] : activity;
  const pulls = openPulls(shown);
  const total = shown.reduce((sum, item) => sum + item.commits.length, 0);
  const days = commitDays(shown, all ? undefined : FIRST);
  const broken = shown.filter((item) => item.error);
  const readable = shown.filter((item) => !item.error);
  const quiet = (text: string) => <p className="px-4 py-3 text-sm text-muted">{readable.length ? text : "อ่านข้อมูลไม่ได้ ดูสาเหตุด้านบน"}</p>;
  const ready = pulls.filter((pull) => !pull.draft).length;

  async function refresh() {
    setRefreshing(true);
    try {
      const latest = await neonRequest<ActivityData>(`${KEY}&fresh=1`);
      await patch(() => latest);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "โหลดใหม่ไม่สำเร็จ ลองอีกครั้ง");
    }
    setRefreshing(false);
  }

  function content() {
    if (loading) return <ListSkeleton rows={5} label="กำลังโหลดความเคลื่อนไหว" />;
    if (!data) return <ErrorState title="โหลดความเคลื่อนไหวไม่สำเร็จ" description={error?.message} onRetry={() => void reload()} />;
    if (!activity.length) {
      return (
        <EmptyState
          icon={<FolderGit2 size={28} />}
          title="ยังไม่ได้เชื่อม repository"
          description={isAdmin ? "เลือกโปรเจกต์แล้ววางลิงก์ GitHub ทีมจะเห็นว่าใครแก้อะไรล่าสุดที่นี่" : "แจ้งแอดมินให้เชื่อม GitHub กับโปรเจกต์ แล้วจะเห็นว่าใครแก้อะไรล่าสุดที่นี่"}
          action={isAdmin ? <Button onClick={() => setConnecting(true)}><Link2 size={17} /> เชื่อม repository</Button> : undefined}
        />
      );
    }
    return (
      <div className="space-y-4 lg:space-y-6">
      {broken.length > 0 && <Broken items={broken} />}
      <div className="grid items-start gap-4 lg:grid-cols-2 lg:grid-rows-[auto_1fr] lg:gap-6 min-[110rem]:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_24rem]">
        <Card className={`min-w-0 overflow-clip ${broken.length ? "" : "max-lg:-mt-4 max-lg:border-t-0!"} ${BLEED}`}>
          <CardHeader title="รอตรวจ" action={ready > 0 && <span className="text-sm tabular-nums text-muted">{ready}</span>} />
          {pulls.length ? <ul className="divide-y divide-border">{pulls.map((pull) => <Pull key={`${pull.repo.fullName}${pull.number}`} pull={pull} />)}</ul> : quiet("ไม่มีโค้ดรอตรวจ")}
        </Card>
        <Card className={`min-w-0 overflow-clip lg:row-span-2 ${BLEED}`}>
          <CardHeader title="แก้ล่าสุด" />
          {days.map(({ day, commits }) => (
            <section key={day ?? "none"} aria-label={dayName(day, today)} className="border-border not-first:border-t">
              <h3 className="border-b border-border bg-surface-soft px-4 py-1.5 text-sm font-medium">{dayName(day, today)}</h3>
              <ul className="divide-y divide-border">{commits.map((commit) => <Commit key={`${commit.repo.fullName}${commit.sha}`} commit={commit} />)}</ul>
            </section>
          ))}
          {!days.length && quiet("ยังไม่มีความเคลื่อนไหว")}
          {!all && total > FIRST && <button type="button" onClick={() => setAll(true)} className="min-h-12 w-full border-t border-border px-4 text-sm font-medium text-accent hover:bg-card-hover">ดูอีก {total - FIRST} รายการ</button>}
        </Card>
        <Card className={`min-w-0 overflow-clip ${BLEED}`}>
          <CardHeader title="Repository" action={<span className="text-sm tabular-nums text-muted">{activity.length + data.more}</span>} />
          <ul className="divide-y divide-border">{readable.map((item) => <Repo key={item.project.fullName} item={item} />)}</ul>
          {data.more > 0 && <p className="border-t border-border px-4 py-3 text-sm text-muted">อีก {data.more} repository เปิดได้จากหน้าโปรเจกต์</p>}
        </Card>
      </div>
      </div>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title="โค้ด"
        tools={activity.length > 0 && (
          <div className={`flex w-full items-center gap-2 ${activity.length > 1 ? "" : "justify-end lg:hidden"} lg:mr-auto lg:max-w-72`}>
            {activity.length > 1 && <div className="min-w-0 flex-1">
              <Select aria-label="เลือก repository" value={only?.project.fullName ?? ""} onChange={(event) => setPicked(event.target.value)}>
                <option value="">ทุก repository</option>
                {activity.map(({ project }) => <option key={project.fullName} value={project.fullName}>{project.clientName}</option>)}
              </Select>
            </div>}
            {only && !only.error && <Link href={filesOf(only.project.fullName)} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-medium text-accent hover:bg-accent-soft lg:hidden">ดูไฟล์ <ChevronRight size={16} aria-hidden /></Link>}
          </div>
        )}
        more={activity.length ? [
          { label: refreshing ? "กำลังโหลด" : "โหลดใหม่", icon: <RefreshCw size={17} className={refreshing ? "animate-spin" : ""} />, onClick: () => void refresh(), disabled: refreshing },
          ...(isAdmin ? [{ label: "เชื่อม repository", icon: <Link2 size={17} />, onClick: () => setConnecting(true) }] : []),
        ] : []}
      />
      {content()}
      {connecting && <ConnectRepo onClose={() => setConnecting(false)} />}
    </PageShell>
  );
}
