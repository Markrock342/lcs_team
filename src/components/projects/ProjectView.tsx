"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { CheckSquare, ChevronRight, FolderKanban, Plus } from "lucide-react";
import { Button, ClientStatusBadge, EmptyState, ErrorState } from "@/components/ui";
import { PageHeader, PageShell, SegmentedTabs } from "@/components/mobile-ui";
import { SplitView } from "@/components/SplitView";
import { StageBar, StageRing } from "@/components/StageRing";
import { ListSkeleton, PageSkeleton } from "@/components/Skeleton";
import { TaskCreate } from "@/components/tasks/TaskCreate";
import { TaskGroups } from "@/components/tasks/TaskGroups";
import { TaskPanel } from "@/components/tasks/TaskPanel";
import { TaskRow, TaskSheet } from "@/components/tasks/TaskRow";
import { useOpenTask } from "@/components/tasks/use-open-task";
import { useTasks, type TasksApi } from "@/components/tasks/use-tasks";
import { NO_WORK, clientName, projectSummaries, type ProjectSummary } from "@/lib/clients/summary";
import { CLIENT_STATUS_LABELS, TASK_COLUMNS } from "@/lib/constants";
import { NeonRequestError } from "@/lib/neon/client";
import { NO_FILTERS, doneRows, subtasksByParent, teamRows } from "@/lib/tasks/rules";
import { thaiDay } from "@/lib/thai-date";
import type { ClientStatus, Task, TaskStatus } from "@/lib/types";
import { ProjectFiles } from "./ProjectFiles";
import { ProjectInfo } from "./ProjectInfo";
import { ProjectPortal } from "./ProjectPortal";
import { ProjectRail } from "./ProjectRail";
import { useProject, type ProjectPart } from "./use-project";

const TABS = ["work", "files", "portal", "info"] as const;
type Tab = (typeof TABS)[number];
const BLEED = "max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!";

/** งานทั้งโปรเจกต์อยู่ขั้นไหนบ้าง */
function WorkSummary({ work, loading, project, client }: { work: ProjectSummary; loading: boolean; project: ProjectPart["api"]; client: ProjectPart["data"]["client"] }) {
  return (
    <section aria-label="ความคืบหน้า" className={`ticket-card space-y-3 p-4 max-lg:-mt-4 max-lg:border-t-0! ${BLEED}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0">
          <span className="font-semibold">{loading ? "กำลังโหลดงาน" : work.total ? `เสร็จ ${work.done} จาก ${work.total} งาน` : "ยังไม่มีงาน"}</span>
          {work.late > 0 && <span className="ml-3 whitespace-nowrap text-sm font-semibold text-(--status-red-fg)">เลยกำหนด {work.late}</span>}
        </p>
        {project.canEdit ? (
          <select aria-label="สถานะโปรเจกต์" value={client.status} onChange={(event) => void project.save({ status: event.target.value as ClientStatus })} className="min-h-11 rounded-lg border border-control bg-card px-2.5 text-base lg:min-h-9 lg:text-sm">
            {Object.entries(CLIENT_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        ) : <ClientStatusBadge status={client.status} />}
      </div>
      {work.total > 0 && (
        <>
          <StageBar counts={work.stages} />
          <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
            {TASK_COLUMNS.map((column, index) => <li key={column.key} className="flex items-center gap-1.5"><StageRing status={column.statuses[0]} size={16} />{column.label} <span className="font-medium tabular-nums text-foreground">{work.stages[index]}</span></li>)}
          </ul>
        </>
      )}
    </section>
  );
}


function ProjectWork({ id, api, onOpen, onCreate }: { id: string; api: TasksApi; onOpen: (id: string) => void; onCreate: () => void }) {
  const today = thaiDay();
  const filters = { ...NO_FILTERS, client: id };
  const children = subtasksByParent(api.tasks);
  const titles = new Map(api.tasks.map((task) => [task.id, task.title]));
  const rows = teamRows(api.tasks, filters);
  const done = doneRows(api.tasks, filters);
  const actions = { today, inProject: true, canEdit: api.canEdit, onOpen, onNext: (task: Task, to: TaskStatus) => void api.changeStatus(task, to) };

  if (api.loading) return <ListSkeleton rows={4} label="กำลังโหลดงาน" />;
  if (api.error && !api.tasks.length) return <ErrorState title="โหลดงานไม่สำเร็จ" description={api.error.message} onRetry={() => void api.reload()} />;
  return (
    <div className="space-y-4 lg:space-y-6">
      {!rows.length && <EmptyState icon={<CheckSquare size={26} />} title={done.length ? "งานเสร็จหมดแล้ว" : "ยังไม่มีงานในโปรเจกต์นี้"} description={done.length ? "เพิ่มงานใหม่ หรือเปลี่ยนสถานะโปรเจกต์เป็นเสร็จแล้ว" : "เพิ่มงานแรกแล้วเลือกคนที่รับผิดชอบ"} action={api.canEdit ? <Button variant="secondary" onClick={onCreate}><Plus size={17} /> เพิ่มงาน</Button> : undefined} />}
      {rows.length > 0 && <TaskGroups className={BLEED} rows={rows} subtasks={children} titles={titles} {...actions} />}
      {done.length > 0 && (
        <details className={`ticket-card group overflow-clip ${BLEED}`}>
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 font-medium">เสร็จแล้ว {done.length} งาน<ChevronRight size={18} aria-hidden className="text-muted transition-transform group-open:rotate-90" /></summary>
          <TaskSheet inProject className="rounded-none! border-x-0! border-b-0!"><ul className="divide-y divide-border">{done.map((task) => <TaskRow key={task.id} task={task} parentTitle={task.parent_id ? titles.get(task.parent_id) : undefined} {...actions} />)}</ul></TaskSheet>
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

  // ปุ่มในรางหายไปพร้อมแท็บเดิม จึงย้ายโฟกัสไปที่แท็บใหม่
  function openFromRail(next: Tab) {
    switchTab(next);
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus());
  }

  return (
    <PageShell>
      <PageHeader
        title={client.name}
        description={clientName(client) ?? undefined}
        back="/clients"
        tabs={<SegmentedTabs<Tab> label="ส่วนของโปรเจกต์" active={tab} onChange={switchTab} tabs={[{ key: "work", label: "งาน" }, { key: "files", label: "ไฟล์และลิงก์" }, { key: "portal", label: "ลูกค้า" }, { key: "info", label: "ข้อมูล" }]} />}
        primary={tab === "work" && tasks.canEdit && { label: "เพิ่มงาน", icon: <Plus size={20} />, onClick: () => setCreating(true), disabled: tasks.loading }}
      />
      {tab === "work" && (
        <SplitView sideLabel="ข้อมูลโปรเจกต์" from="xl" width="sm" side={<div className="max-xl:hidden"><ProjectRail data={data} canEdit={project.canEdit} onTab={openFromRail} /></div>}>
          <div className="space-y-4 lg:space-y-6">
            <WorkSummary work={work} loading={tasks.loading} project={project} client={client} />
            <ProjectWork id={id} api={tasks} onOpen={panel.open} onCreate={() => setCreating(true)} />
          </div>
        </SplitView>
      )}
      {tab === "files" && <ProjectFiles data={data} api={project} />}
      {tab === "portal" && <ProjectPortal data={data} api={project} onOpenTask={panel.open} />}
      {tab === "info" && <ProjectInfo data={data} api={project} />}

      {creating && !tasks.loading && <TaskCreate api={tasks} clientId={id} onClose={() => setCreating(false)} onCreated={(created, repeated) => { switchTab("work"); if (repeated) panel.open(created); }} />}
      <TaskPanel taskId={panel.openId} api={tasks} onOpen={panel.open} onClose={panel.close} />
    </PageShell>
  );
}
