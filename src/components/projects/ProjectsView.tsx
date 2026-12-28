"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { AlertTriangle, FolderKanban, Plus, Search } from "lucide-react";
import { Avatar, Button, ClientStatusBadge, EmptyState, ErrorState } from "@/components/ui";
import { PageHeader, PageShell, SearchField, SegmentedTabs } from "@/components/mobile-ui";
import { ListSkeleton } from "@/components/Skeleton";
import { StageBar, StageRing } from "@/components/StageRing";
import { useRole } from "@/components/RoleProvider";
import { useTasks } from "@/components/tasks/use-tasks";
import { NO_WORK, byAttention, clientName, matchesProject, projectSummaries, projectTab, type ProjectSummary, type ProjectTab } from "@/lib/clients/summary";
import { dueText } from "@/lib/tasks/rules";
import { thaiDay } from "@/lib/thai-date";
import type { Client, Profile } from "@/lib/types";
import { ProjectCreate } from "./ProjectCreate";

const FACES = 4;
const EMPTY: Record<ProjectTab, string> = { current: "ยังไม่มีโปรเจกต์ที่กำลังทำ", paused: "ไม่มีโปรเจกต์ที่พักไว้", completed: "ยังไม่มีโปรเจกต์ที่เสร็จ" };

/** จอคอมเป็นการ์ดในตาราง มือถือเป็นแถวในแผ่นเดียว */
function ProjectCard({ project, work, profiles, today, showStatus }: { project: Client; work: ProjectSummary; profiles: Profile[]; today: string; showStatus: boolean }) {
  const people = work.people.map((id) => profiles.find((person) => person.id === id)).filter((person): person is Profile => Boolean(person));
  const next = work.next[0] && dueText(work.next[0], today);
  const company = clientName(project);
  return (
    <li>
      <Link href={`/clients/${project.id}`} className="group flex h-full flex-col gap-2 px-4 py-3 transition-colors hover:bg-card-hover active:bg-card-hover lg:gap-3 lg:rounded-2xl lg:border lg:border-border lg:bg-card lg:p-4 lg:hover:border-control">
        <span className="flex items-start gap-3">
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate font-semibold group-hover:text-accent">{project.name}</span>
              {showStatus && <ClientStatusBadge status={project.status} />}
            </span>
            {company && <span className="block truncate text-sm text-muted">{company}</span>}
          </span>
          {people.length > 0 && (
            <span className="flex shrink-0 -space-x-2" title={people.map((person) => person.display_name).join(", ")}>
              {people.slice(0, FACES).map((person) => <span key={person.id} className="rounded-full ring-2 ring-card"><Avatar name={person.display_name} src={person.avatar_url} size="sm" /></span>)}
              {people.length > FACES && <span className="flex size-7 items-center justify-center rounded-full bg-surface-raised text-xs font-semibold ring-2 ring-card">+{people.length - FACES}</span>}
            </span>
          )}
        </span>
        <span className="block space-y-1.5">
          <span className="flex flex-wrap items-center justify-between gap-x-3 text-sm text-muted">
            <span>{work.total ? `เสร็จ ${work.done} จาก ${work.total} งาน` : "ยังไม่มีงาน"}</span>
            <span className="flex gap-3">
              {next && !next.late && <span className="lg:hidden">{next.soon ? next.text : `ส่ง ${next.text}`}</span>}
              {work.review > 0 && <span>รอตรวจ {work.review}</span>}
              {work.late > 0 && <span className="inline-flex items-center gap-1 font-semibold text-(--status-red-fg)"><AlertTriangle size={14} aria-hidden />เลยกำหนด {work.late}</span>}
            </span>
          </span>
          <StageBar counts={work.stages} />
        </span>
        {work.next.length > 0 && (
          <span className="block space-y-2.5 border-t border-border pt-3 text-sm max-lg:hidden">
            {work.next.map((task) => {
              const due = dueText(task, today);
              return (
                <span key={task.id} className="flex items-center gap-2">
                  <StageRing status={task.status} size={16} />
                  <span className="min-w-0 flex-1 truncate">{task.title}</span>
                  {due && <span className={`shrink-0 text-xs ${due.late ? "font-medium text-(--status-red-fg)" : "text-muted"}`}>{due.text}</span>}
                </span>
              );
            })}
          </span>
        )}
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
  const [searchOpen, setSearchOpen] = useState(false);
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
    return <ul className="grid grid-cols-1 max-lg:-mx-4 max-lg:-mt-4 max-lg:divide-y max-lg:divide-border max-lg:border-b max-lg:border-border max-lg:bg-card lg:grid-cols-2 lg:gap-4 xl:grid-cols-3 min-[110rem]:grid-cols-4">{shown.map((project) => <ProjectCard key={project.id} project={project} work={work.get(project.id) ?? NO_WORK} profiles={profiles} today={today} showStatus={searching || project.status === "lead"} />)}</ul>;
  }

  return (
    <PageShell>
      <PageHeader
        title="โปรเจกต์"
        tabs={
          <div className="flex items-center gap-1">
            <div className="min-w-0 flex-1">
              <SegmentedTabs<ProjectTab>
                label="เลือกสถานะโปรเจกต์"
                active={tab}
                onChange={(key) => { setTab(key); setQuery(""); }}
                tabs={[{ key: "current", label: "กำลังทำ", count: count("current") }, { key: "paused", label: "พักงาน", count: count("paused") }, { key: "completed", label: "เสร็จแล้ว", count: count("completed") }]}
              />
            </div>
            <button type="button" aria-label="ค้นหาโปรเจกต์" aria-expanded={searchOpen} onClick={() => { setSearchOpen(!searchOpen); if (searchOpen) setQuery(""); }} className={`flex size-11 shrink-0 touch-manipulation items-center justify-center rounded-lg text-muted active:bg-surface-raised lg:hidden ${searchOpen ? "bg-accent-soft text-accent" : ""}`}><Search size={20} aria-hidden /></button>
          </div>
        }
        tools={<SearchField label="ค้นหาโปรเจกต์หรือลูกค้า" value={query} onChange={setQuery} />}
        toolsClosed={!searchOpen}
        primary={canEdit && { label: "สร้างโปรเจกต์", icon: <Plus size={20} />, onClick: () => setCreating(true) }}
      />
      {content()}
      {createOpen && <ProjectCreate onClose={closeCreate} onCreated={(id) => router.push(`/clients/${id}`)} />}
    </PageShell>
  );
}
