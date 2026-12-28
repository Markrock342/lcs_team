"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { CheckSquare, ChevronRight, FolderKanban, Plus } from "lucide-react";
import { Button, ClientStatusBadge, EmptyState, ErrorState } from "@/components/ui";
import { PageHeader, PageShell, SegmentedTabs } from "@/components/mobile-ui";
import { ListSkeleton, PageSkeleton } from "@/components/Skeleton";
import { TaskCreate } from "@/components/tasks/TaskCreate";
import { TaskGroups } from "@/components/tasks/TaskGroups";
import { TaskPanel } from "@/components/tasks/TaskPanel";
import { TaskRow } from "@/components/tasks/TaskRow";
import { useOpenTask } from "@/components/tasks/use-open-task";
import { useTasks, type TasksApi } from "@/components/tasks/use-tasks";
import { NO_WORK, projectSummaries } from "@/lib/clients/summary";
import { CLIENT_STATUS_LABELS } from "@/lib/constants";
import { NeonRequestError } from "@/lib/neon/client";
import { NO_FILTERS, doneRows, subtasksByParent, teamRows } from "@/lib/tasks/rules";
import { thaiDay } from "@/lib/thai-date";
import type { ClientStatus, Task, TaskStatus } from "@/lib/types";
import { ProgressBar } from "./ProgressBar";
import { ProjectFiles } from "./ProjectFiles";
import { ProjectInfo } from "./ProjectInfo";
import { ProjectPortal } from "./ProjectPortal";
import { useProject } from "./use-project";

const TABS = ["work", "files", "portal", "info"] as const;
type Tab = (typeof TABS)[number];

function ProjectWork({ id, api, onOpen, onCreate }: { id: string; api: TasksApi; onOpen: (id: string) => void; onCreate: () => void }) {
  const today = thaiDay();
  const filters = { ...NO_FILTERS, client: id };
  const children = subtasksByParent(api.tasks);
  const titles = new Map(api.tasks.map((task) => [task.id, task.title]));
  const rows = teamRows(api.tasks, filters);
  const done = doneRows(api.tasks, filters);
  const actions = { today, canEdit: api.canEdit, onOpen, onNext: (task: Task, to: TaskStatus) => void api.changeStatus(task, to) };

  if (api.loading) return <ListSkeleton rows={4} label="กำลังโหลดงาน" />;
  if (api.error && !api.tasks.length) return <ErrorState title="โหลดงานไม่สำเร็จ" description={api.error.message} onRetry={() => void api.reload()} />;
  return (
    <div className="space-y-5">
      {!rows.length && <EmptyState icon={<CheckSquare size={26} />} title={done.length ? "งานเสร็จหมดแล้ว" : "ยังไม่มีงานในโปรเจกต์นี้"} description={done.length ? "เพิ่มงานใหม่ หรือเปลี่ยนสถานะโปรเจกต์เป็นเสร็จแล้ว" : "เพิ่มงานแรกแล้วเลือกคนที่รับผิดชอบ"} action={api.canEdit ? <Button variant="secondary" onClick={onCreate}><Plus size={17} /> เพิ่มงาน</Button> : undefined} />}
      {rows.length > 0 && <TaskGroups rows={rows} subtasks={children} titles={titles} {...actions} />}
      {done.length > 0 && (
        <details className="ticket-card group">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 font-medium">เสร็จแล้ว {done.length} งาน<ChevronRight size={18} aria-hidden className="text-muted transition-transform group-open:rotate-90" /></summary>
          <ul className="@container divide-y divide-border border-t border-border">{done.map((task) => <TaskRow key={task.id} task={task} parentTitle={task.parent_id ? titles.get(task.parent_id) : undefined} {...actions} />)}</ul>
        </details>
      )}
    </div>
  );
}

export function ProjectView({ id }: { id: string }) {
  const params = useSearchParams();
  const project = useProject(id);
  const tasks = useTasks();
  const panel = useOpenTask();
  const [creating, setCreating] = useState(false);
  const asked = params.get("tab") as Tab | null;
  const [tab, setTab] = useState<Tab>(asked && TABS.includes(asked) ? asked : "work");
  const { data } = project;

  if (project.loading) return <PageSkeleton />;
  if (!data) {
    const missing = project.error instanceof NeonRequestError && project.error.status === 404;
    return (
      <PageShell>
        <PageHeader title="โปรเจกต์" back="/clients" />
        {missing
          ? <EmptyState icon={<FolderKanban size={26} />} title="ไม่พบโปรเจกต์นี้" description="อาจถูกลบไปแล้ว หรือลิงก์ไม่ครบ" />
          : <ErrorState title="โหลดโปรเจกต์ไม่สำเร็จ" description={project.error?.message} onRetry={() => void project.reload()} />}
      </PageShell>
    );
  }

  const { client } = data;
  const work = projectSummaries(tasks.tasks, thaiDay()).get(id) ?? NO_WORK;

  function switchTab(next: Tab) {
    setTab(next);
    const query = new URLSearchParams(window.location.search);
    query.set("tab", next);
    window.history.replaceState(null, "", `${window.location.pathname}?${query}`);
  }

  return (
    <PageShell>
      <PageHeader
        title={client.name}
        description={client.company && client.company !== client.name ? client.company : undefined}
        back="/clients"
        tabs={<SegmentedTabs<Tab> label="ส่วนของโปรเจกต์" active={tab} onChange={switchTab} tabs={[{ key: "work", label: "งาน" }, { key: "files", label: "ไฟล์และลิงก์" }, { key: "portal", label: "ลูกค้า" }, { key: "info", label: "ข้อมูล" }]} />}
        primary={tasks.canEdit && { label: "เพิ่มงาน", icon: <Plus size={20} />, onClick: () => setCreating(true), disabled: tasks.loading }}
      />
      <div className="ticket-card flex flex-wrap items-center gap-x-6 gap-y-3 p-4">
        <div className="min-w-48 flex-1 space-y-1.5">
          <p className="flex flex-wrap justify-between gap-x-3 text-sm text-muted">
            <span>{tasks.loading ? "กำลังโหลดงาน" : work.total ? `เสร็จ ${work.done} จาก ${work.total} งาน` : "ยังไม่มีงาน"}</span>
            {work.late > 0 && <span className="font-semibold text-(--status-red-fg)">เลยกำหนด {work.late}</span>}
          </p>
          <ProgressBar percent={work.percent} />
        </div>
        {project.canEdit ? (
          <label className="flex items-center gap-2.5 text-sm text-muted max-sm:w-full">
            สถานะโปรเจกต์
            <select value={client.status} onChange={(event) => void project.save({ status: event.target.value as ClientStatus })} className="min-h-11 rounded-xl border border-border bg-background px-3 text-base text-foreground max-sm:flex-1">
              {Object.entries(CLIENT_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        ) : <ClientStatusBadge status={client.status} />}
      </div>

      {tab === "work" && <ProjectWork id={id} api={tasks} onOpen={panel.open} onCreate={() => setCreating(true)} />}
      {tab === "files" && <ProjectFiles data={data} api={project} />}
      {tab === "portal" && <ProjectPortal data={data} api={project} onOpenTask={panel.open} />}
      {tab === "info" && <ProjectInfo data={data} api={project} />}

      {creating && !tasks.loading && <TaskCreate api={tasks} clientId={id} onClose={() => setCreating(false)} onCreated={(created, repeated) => { switchTab("work"); if (repeated) panel.open(created); }} />}
      <TaskPanel taskId={panel.openId} api={tasks} onOpen={panel.open} onClose={panel.close} />
    </PageShell>
  );
}
