"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { AlertTriangle, CalendarDays, ClipboardCheck, FolderKanban, Plus, Search } from "lucide-react";
import { Avatar, Button, ClientStatusBadge, EmptyState, ErrorState } from "@/components/ui";
import { PageHeader, PageShell, SegmentedTabs } from "@/components/mobile-ui";
import { ListSkeleton } from "@/components/Skeleton";
import { useRole } from "@/components/RoleProvider";
import { useTasks } from "@/components/tasks/use-tasks";
import { NO_WORK, byAttention, matchesProject, projectSummaries, projectTab, type ProjectSummary, type ProjectTab } from "@/lib/clients/summary";
import { shortDay, thaiDay } from "@/lib/thai-date";
import type { Client, Profile } from "@/lib/types";
import { ProgressBar } from "./ProgressBar";
import { ProjectCreate } from "./ProjectCreate";

const FACES = 4;
const EMPTY: Record<ProjectTab, string> = { current: "ยังไม่มีโปรเจกต์ที่กำลังทำ", paused: "ไม่มีโปรเจกต์ที่พักไว้", completed: "ยังไม่มีโปรเจกต์ที่เสร็จ" };

function ProjectCard({ project, work, profiles, today }: { project: Client; work: ProjectSummary; profiles: Profile[]; today: string }) {
  const people = work.people.map((id) => profiles.find((person) => person.id === id)).filter((person): person is Profile => Boolean(person));
  return (
    <li>
      <Link href={`/clients/${project.id}`} className="job-jacket group flex h-full flex-col gap-3 p-4">
        <span className="flex items-start gap-3">
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 font-semibold leading-snug wrap-anywhere group-hover:text-accent">{project.name}</span>
            {project.company && project.company !== project.name && <span className="mt-0.5 block truncate text-sm text-muted">{project.company}</span>}
          </span>
          <ClientStatusBadge status={project.status} />
        </span>
        <span className="mt-auto block space-y-1.5">
          <span className="flex justify-between text-sm text-muted"><span>{work.total ? `เสร็จ ${work.done} จาก ${work.total} งาน` : "ยังไม่มีงาน"}</span>{work.total > 0 && <span className="tabular-nums">{work.percent}%</span>}</span>
          <ProgressBar percent={work.percent} />
        </span>
        <span className="flex min-h-7 items-center gap-x-3 gap-y-1 text-sm">
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-muted">
            {work.late > 0 && <span className="inline-flex items-center gap-1 font-semibold text-(--status-red-fg)"><AlertTriangle size={14} aria-hidden />เลยกำหนด {work.late}</span>}
            {work.review > 0 && <span className="inline-flex items-center gap-1 font-semibold text-(--status-violet-fg)"><ClipboardCheck size={14} aria-hidden />รอตรวจ {work.review}</span>}
            {!work.late && work.nextDue && <span className="inline-flex items-center gap-1"><CalendarDays size={14} aria-hidden />ส่งถัดไป {shortDay(work.nextDue, today)}</span>}
          </span>
          {people.length > 0 && (
            <span className="flex shrink-0 -space-x-2" title={people.map((person) => person.display_name).join(", ")}>
              {people.slice(0, FACES).map((person) => <span key={person.id} className="rounded-full ring-2 ring-card"><Avatar name={person.display_name} src={person.avatar_url} size="sm" /></span>)}
              {people.length > FACES && <span className="flex size-7 items-center justify-center rounded-full bg-surface-soft text-xs font-semibold ring-2 ring-card">+{people.length - FACES}</span>}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

export function ProjectsView() {
  const router = useRouter();
  const params = useSearchParams();
  const { can } = useRole();
  const canEdit = can("manage_clients");
  const { clients, tasks, profiles, loading, error, reload } = useTasks();
  const [tab, setTab] = useState<ProjectTab>("current");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const today = thaiDay();
  const work = useMemo(() => projectSummaries(tasks, today), [tasks, today]);
  const searching = Boolean(query.trim());
  // ค้นหาแล้วเห็นทุกสถานะ ไม่ต้องเดาว่าอยู่แท็บไหน
  const shown = clients.filter((project) => (searching ? matchesProject(project, query) : projectTab(project.status) === tab)).sort(byAttention(work));
  const count = (key: ProjectTab) => (loading ? undefined : clients.filter((project) => projectTab(project.status) === key).length);
  const createOpen = canEdit && (creating || params.get("create") === "1");

  function closeCreate() {
    setCreating(false);
    if (params.get("create")) window.history.replaceState(null, "", "/clients");
  }

  function content() {
    if (loading) return <ListSkeleton rows={6} label="กำลังโหลดโปรเจกต์" />;
    if (error && !clients.length) return <ErrorState title="โหลดโปรเจกต์ไม่สำเร็จ" description={error.message} onRetry={() => void reload()} />;
    if (!shown.length && searching) return <EmptyState icon={<Search size={26} />} title="ไม่พบโปรเจกต์ที่ค้นหา" description="ลองค้นด้วยชื่อโปรเจกต์ ชื่อลูกค้า หรือผู้ติดต่อ" action={<Button variant="secondary" onClick={() => setQuery("")}>ล้างคำค้น</Button>} />;
    if (!shown.length) return <EmptyState icon={<FolderKanban size={26} />} title={EMPTY[tab]} description={tab === "current" ? "สร้างโปรเจกต์แล้วเพิ่มงานให้ทีมได้ทันที" : "เปลี่ยนสถานะได้ในหน้าโปรเจกต์"} action={tab === "current" && canEdit ? <Button onClick={() => setCreating(true)}><Plus size={17} /> สร้างโปรเจกต์</Button> : undefined} />;
    return <ul className="stagger grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">{shown.map((project) => <ProjectCard key={project.id} project={project} work={work.get(project.id) ?? NO_WORK} profiles={profiles} today={today} />)}</ul>;
  }

  return (
    <PageShell width="wide">
      <PageHeader title="โปรเจกต์" action={canEdit ? <Button onClick={() => setCreating(true)}><Plus size={18} /> สร้างโปรเจกต์</Button> : undefined} />
      <div className="flex flex-wrap items-center gap-2.5">
        <SegmentedTabs<ProjectTab>
          label="เลือกสถานะโปรเจกต์"
          active={tab}
          onChange={(key) => { setTab(key); setQuery(""); }}
          tabs={[{ key: "current", label: "กำลังทำ", count: count("current") }, { key: "paused", label: "พักงาน", count: count("paused") }, { key: "completed", label: "เสร็จแล้ว", count: count("completed") }]}
        />
        <label className="relative min-w-0 flex-1 basis-48">
          <span className="sr-only">ค้นหาโปรเจกต์</span>
          <Search size={16} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ค้นหาโปรเจกต์หรือลูกค้า" className="min-h-11 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-base" />
        </label>
      </div>
      {content()}
      {createOpen && <ProjectCreate onClose={closeCreate} onCreated={(id) => router.push(`/clients/${id}`)} />}
    </PageShell>
  );
}
