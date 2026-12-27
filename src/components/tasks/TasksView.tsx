"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, CheckSquare, LayoutGrid, List, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { Button, EmptyState, ErrorState } from "@/components/ui";
import { PageHeader, PageShell, SegmentedTabs } from "@/components/mobile-ui";
import { ListSkeleton } from "@/components/Skeleton";
import { TASK_PRIORITY_LABELS } from "@/lib/constants";
import { useStoredChoice } from "@/lib/stored-choice";
import { DUE_GROUP_LABELS, NO_ASSIGNEE, NO_FILTERS, columnOf, doneRows, groupByDue, matchesFilters, myRows, sharedTaskIds, subtasksByParent, teamRows, type TaskFilters } from "@/lib/tasks/rules";
import { thaiDay } from "@/lib/thai-date";
import type { TaskPriority } from "@/lib/types";
import { TaskBoard } from "./TaskBoard";
import { TaskCreate } from "./TaskCreate";
import { TaskFiltersDialog, columnFromStatus } from "./TaskFiltersDialog";
import { TaskPanel } from "./TaskPanel";
import { TaskRow } from "./TaskRow";
import { useOpenTask } from "./use-open-task";
import { useTasks } from "./use-tasks";

type Tab = "mine" | "team" | "done";
const VIEWS = ["list", "board"] as const;
const DONE_PAGE = 40;

export function TasksView() {
  const params = useSearchParams();
  const api = useTasks();
  const panel = useOpenTask();
  const today = thaiDay();
  const linkStatus = params.get("status");
  const [filters, setFilters] = useState<TaskFilters>(() => ({ ...NO_FILTERS, client: params.get("client") ?? "", assignee: params.get("assignee") ?? "", column: linkStatus === "done" ? "" : columnFromStatus(linkStatus) }));
  // มาจากลิงก์ของโปรเจกต์หรือสถานะ ต้องเห็นงานทั้งทีม ไม่ใช่เฉพาะของตัวเอง
  const [tab, setTab] = useState<Tab>(() => (linkStatus === "done" ? "done" : linkStatus || params.get("client") || params.get("assignee") ? "team" : "mine"));
  const [view, setView] = useStoredChoice("lcs-tasks-view", VIEWS, "list");
  const [filterOpen, setFilterOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [doneLimit, setDoneLimit] = useState(DONE_PAGE);
  const createOpen = api.canEdit && (creating || params.get("create") === "1");

  const { tasks, userId } = api;
  const scoped = tab === "mine" ? { ...filters, assignee: "" } : filters;
  const mine = useMemo(() => myRows(tasks, userId, NO_FILTERS).length, [tasks, userId]);
  const titles = useMemo(() => new Map(tasks.map((task) => [task.id, task.title])), [tasks]);
  const children = useMemo(() => subtasksByParent(tasks), [tasks]);
  const rows = tab === "mine" ? myRows(tasks, userId, scoped) : tab === "team" ? teamRows(tasks, scoped) : [];
  const done = tab === "done" ? doneRows(tasks, scoped) : [];
  const shared = useMemo(() => sharedTaskIds(tasks), [tasks]);
  const board = view === "board" && tab !== "done";
  const boardTasks = board
    ? tasks.filter((task) => !(scoped.assignee === NO_ASSIGNEE && shared.has(task.id)) && (tab === "team" || task.assigned_to === userId) && matchesFilters(task, scoped)).sort((a, b) =>
      columnOf(a.status).key === "done" && columnOf(b.status).key === "done"
        ? b.updated_at.localeCompare(a.updated_at)
        : (a.due_date ?? "9999").localeCompare(b.due_date ?? "9999"))
    : [];
  const count = tab === "done" ? done.length : board ? boardTasks.length : rows.length;

  const chips = [
    filters.client && { key: "client", label: api.clients.find((client) => client.id === filters.client)?.name ?? "โปรเจกต์" },
    tab !== "mine" && filters.assignee && { key: "assignee", label: api.profiles.find((person) => person.id === filters.assignee)?.display_name ?? "ยังไม่มีผู้รับผิดชอบ" },
    tab !== "done" && filters.column && { key: "column", label: columnOf(filters.column === "todo" ? "pending" : filters.column).label },
    filters.priority && { key: "priority", label: `ความสำคัญ ${TASK_PRIORITY_LABELS[filters.priority as TaskPriority]}` },
  ].filter((chip): chip is { key: string; label: string } => Boolean(chip));
  const narrowed = chips.length > 0 || Boolean(filters.query.trim());

  const closeCreate = () => {
    setCreating(false);
    if (params.get("create")) panel.close();
  };
  const actions = { canEdit: api.canEdit, today, onOpen: panel.open, onNext: (task: Parameters<typeof api.changeStatus>[0], to: Parameters<typeof api.changeStatus>[1]) => void api.changeStatus(task, to) };

  function content() {
    if (api.loading) return <ListSkeleton rows={6} label="กำลังโหลดงาน" />;
    if (api.error && !tasks.length) return <ErrorState title="โหลดงานไม่สำเร็จ" description={api.error.message} onRetry={() => void api.reload()} />;
    if (!count && narrowed) {
      return <EmptyState icon={<Search size={26} />} title="ไม่พบงานที่ตรงเงื่อนไข" description="ลองเปลี่ยนคำค้นหรือล้างตัวกรอง" action={<Button variant="secondary" onClick={() => setFilters(NO_FILTERS)}>ล้างทั้งหมด</Button>} />;
    }
    if (!count && tab === "mine") {
      return <EmptyState icon={<CheckCircle2 size={26} />} title="ไม่มีงานค้างของคุณ" description="ดูงานของทีมที่ยังไม่มีคนทำ หรือสร้างงานใหม่" action={<Button variant="secondary" onClick={() => setTab("team")}>ดูงานทั้งทีม</Button>} />;
    }
    if (!count) {
      return <EmptyState icon={<CheckSquare size={26} />} title={tab === "done" ? "ยังไม่มีงานที่เสร็จ" : "ยังไม่มีงาน"} description={tab === "done" ? "งานที่กดเสร็จแล้วจะอยู่ที่นี่" : "สร้างงานแรกแล้วเลือกคนที่รับผิดชอบ"} action={tab === "team" && api.canEdit ? <Button onClick={() => setCreating(true)}><Plus size={17} /> สร้างงาน</Button> : undefined} />;
    }
    if (board) return <TaskBoard tasks={boardTasks} titles={titles} today={today} canEdit={api.canEdit} onOpen={panel.open} onMove={(task, to) => void api.changeStatus(task, to)} onShowDone={() => setTab("done")} />;
    if (tab === "done") {
      return (
        <div className="space-y-3">
          <ul className="stagger space-y-2.5">
            {done.slice(0, doneLimit).map((task) => <TaskRow key={task.id} task={task} parentTitle={task.parent_id ? titles.get(task.parent_id) : undefined} {...actions} />)}
          </ul>
          {done.length > doneLimit && <Button variant="secondary" className="w-full" onClick={() => setDoneLimit((limit) => limit + DONE_PAGE)}>ดูเพิ่ม (เหลือ {done.length - doneLimit} งาน)</Button>}
        </div>
      );
    }
    return groupByDue(rows, today).map((group) => (
      <section key={group.key} aria-labelledby={`due-${group.key}`} className="space-y-2.5">
        <h2 id={`due-${group.key}`} className={`flex items-center gap-2 text-sm font-semibold ${group.key === "overdue" ? "text-(--status-red-fg)" : "text-muted"}`}>
          {DUE_GROUP_LABELS[group.key]} <span className="font-normal tabular-nums">{group.rows.length}</span>
        </h2>
        <ul className="stagger space-y-2.5">
          {group.rows.map((row) => (
            <TaskRow
              key={row.task.id}
              task={row.task}
              subtasks={row.subtasks}
              allSubtasks={children.get(row.task.id)}
              openSubtasks={narrowed}
              parentTitle={row.task.parent_id ? titles.get(row.task.parent_id) : undefined}
              {...actions}
            />
          ))}
        </ul>
      </section>
    ));
  }

  return (
    <PageShell width="wide">
      <PageHeader title="งาน" action={api.canEdit ? <Button onClick={() => setCreating(true)}><Plus size={18} /> สร้างงาน</Button> : undefined} />

      <div className="flex flex-wrap items-center gap-2.5">
        <SegmentedTabs<Tab>
          label="เลือกชุดงาน"
          active={tab}
          onChange={setTab}
          tabs={[{ key: "mine", label: "ของฉัน", count: api.loading ? undefined : mine }, { key: "team", label: "ทั้งทีม" }, { key: "done", label: "เสร็จแล้ว" }]}
        />
        <label className="relative min-w-0 flex-1 basis-40">
          <span className="sr-only">ค้นหางาน</span>
          <Search size={16} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input type="search" value={filters.query} onChange={(event) => setFilters({ ...filters, query: event.target.value })} placeholder="ค้นหางาน" className="min-h-11 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-base" />
        </label>
        <Button type="button" variant="secondary" onClick={() => setFilterOpen(true)}>
          <SlidersHorizontal size={16} aria-hidden /> ตัวกรอง{chips.length > 0 && ` (${chips.length})`}
        </Button>
        {tab !== "done" && (
          <Button type="button" variant="secondary" onClick={() => setView(board ? "list" : "board")} aria-label={board ? "ดูแบบรายการ" : "ดูแบบกระดาน"}>
            {board ? <List size={17} aria-hidden /> : <LayoutGrid size={17} aria-hidden />}<span className="max-sm:hidden">{board ? "รายการ" : "กระดาน"}</span>
          </Button>
        )}
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {chips.map((chip) => (
            <button key={chip.key} type="button" aria-label={`เอาตัวกรอง ${chip.label} ออก`} onClick={() => setFilters({ ...filters, [chip.key]: "" })} className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full bg-accent/12 px-3.5 text-sm font-medium text-accent hover:bg-accent/20">
              <span className="truncate">{chip.label}</span><X size={14} aria-hidden className="shrink-0" />
            </button>
          ))}
        </div>
      )}

      {content()}

      <TaskFiltersDialog open={filterOpen} onClose={() => setFilterOpen(false)} filters={filters} onChange={setFilters} mine={tab === "mine"} onTab={setTab} count={count} api={api} />
      {createOpen && !api.loading && <TaskCreate api={api} clientId={params.get("create") === "1" ? params.get("client") ?? undefined : undefined} onClose={closeCreate} onCreated={(id, repeated) => { if (tab === "done") setTab("team"); if (repeated) panel.open(id); }} />}
      <TaskPanel taskId={panel.openId} api={api} onOpen={panel.open} onClose={panel.close} />
    </PageShell>
  );
}
