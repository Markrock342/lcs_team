"use client";

import { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, CheckSquare, LayoutGrid, List, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { Button, EmptyState, ErrorState } from "@/components/ui";
import { PageHeader, PageShell, SearchField, SegmentedTabs } from "@/components/mobile-ui";
import { useWide } from "@/hooks/useWide";
import { ListSkeleton } from "@/components/Skeleton";
import { TASK_PRIORITY_LABELS } from "@/lib/constants";
import { useStoredChoice } from "@/lib/stored-choice";
import { NO_ASSIGNEE, NO_FILTERS, columnOf, doneRows, matchesFilters, myRows, sharedTaskIds, subtasksByParent, teamRows, type TaskFilters } from "@/lib/tasks/rules";
import { thaiDay } from "@/lib/thai-date";
import type { TaskPriority } from "@/lib/types";
import { TaskBoard } from "./TaskBoard";
import { TaskCreate } from "./TaskCreate";
import { TaskFiltersDialog, columnFromStatus } from "./TaskFiltersDialog";
import { TaskGroups } from "./TaskGroups";
import { TaskPanel } from "./TaskPanel";
import { TaskRow, TaskSheet } from "./TaskRow";
import { useOpenTask } from "./use-open-task";
import { useTasks } from "./use-tasks";

type Tab = "mine" | "team" | "done";
const VIEWS = ["list", "board"] as const;
const DONE_PAGE = 40;
const TOOL = "flex size-11 shrink-0 touch-manipulation items-center justify-center rounded-lg text-muted active:bg-surface-raised lg:hidden";
/** มือถือให้รายการชิดขอบจอ ได้พื้นที่ชื่องานเต็มที่ */
const BLEED = "max-lg:-mx-4 max-lg:-mt-4 max-lg:rounded-none! max-lg:border-x-0! max-lg:border-t-0!";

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
  const docked = useWide("(min-width: 96rem)");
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
  const toggle = board
    ? { label: "รายการ", icon: <List size={18} aria-hidden />, onClick: () => setView("list") }
    : { label: "กระดาน", icon: <LayoutGrid size={18} aria-hidden />, onClick: () => setView("board") };
  const actions = { canEdit: api.canEdit, today, mine: tab === "mine", openId: panel.openId, onOpen: panel.open, onNext: (task: Parameters<typeof api.changeStatus>[0], to: Parameters<typeof api.changeStatus>[1]) => void api.changeStatus(task, to) };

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
    if (board) return <TaskBoard tasks={boardTasks} titles={titles} today={today} canEdit={api.canEdit} mine={tab === "mine"} openId={panel.openId} onOpen={panel.open} onMove={(task, to) => void api.changeStatus(task, to)} onShowDone={() => setTab("done")} />;
    if (tab === "done") {
      return (
        <div className="space-y-3">
          <TaskSheet head className={BLEED}><ul className="divide-y divide-border">
            {done.slice(0, doneLimit).map((task) => <TaskRow key={task.id} task={task} parentTitle={task.parent_id ? titles.get(task.parent_id) : undefined} {...actions} />)}
          </ul></TaskSheet>
          {done.length > doneLimit && <Button variant="secondary" className="w-full" onClick={() => setDoneLimit((limit) => limit + DONE_PAGE)}>ดูเพิ่ม (เหลือ {done.length - doneLimit} งาน)</Button>}
        </div>
      );
    }
    return <TaskGroups rows={rows} subtasks={children} titles={titles} openSubtasks={narrowed} className={BLEED} {...actions} />;
  }

  return (
    <PageShell>
      <PageHeader
        title="งาน"
        tabs={
          <div className="flex items-center gap-1">
            <div className="min-w-0 flex-1">
              <SegmentedTabs<Tab>
                label="เลือกชุดงาน"
                active={tab}
                onChange={setTab}
                tabs={[{ key: "mine", label: "ของฉัน", count: api.loading ? undefined : mine }, { key: "team", label: "ทั้งทีม" }, ...(board ? [] : [{ key: "done" as const, label: "เสร็จแล้ว" }])]}
              />
            </div>
            {tab !== "done" && <button type="button" aria-label={toggle.label} onClick={toggle.onClick} className={TOOL}>{toggle.icon}</button>}
            <button type="button" aria-label={`ค้นหาและตัวกรอง${chips.length ? ` ใช้อยู่ ${chips.length}` : ""}`} onClick={() => setFilterOpen(true)} className={`${TOOL} ${chips.length ? "bg-accent-soft text-accent" : ""}`}><SlidersHorizontal size={20} aria-hidden /></button>
          </div>
        }
        tools={<>
          <SearchField label="ค้นหางาน" value={filters.query} onChange={(query) => setFilters({ ...filters, query })} />
          <Button type="button" variant="secondary" className="max-lg:hidden" onClick={() => setFilterOpen(true)}>
            <SlidersHorizontal size={16} aria-hidden /> ตัวกรอง{chips.length > 0 && ` (${chips.length})`}
          </Button>
          {tab !== "done" && <Button type="button" variant="secondary" className="max-lg:hidden" onClick={toggle.onClick}>{toggle.icon}{toggle.label}</Button>}
        </>}
        toolsClosed
        primary={api.canEdit && { label: "สร้างงาน", icon: <Plus size={20} />, onClick: () => setCreating(true) }}
      />

      {(chips.length > 0 || filters.query) && (
        <div className={`flex flex-wrap gap-2 ${chips.length ? "" : "lg:hidden"}`}>
          {filters.query && <button type="button" aria-label="ล้างคำค้น" onClick={() => setFilters({ ...filters, query: "" })} className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full bg-accent-soft px-3.5 text-sm font-medium text-accent lg:hidden"><span className="truncate">ค้นหา: {filters.query}</span><X size={14} aria-hidden className="shrink-0" /></button>}
          {chips.map((chip) => (
            <button key={chip.key} type="button" aria-label={`เอาตัวกรอง ${chip.label} ออก`} onClick={() => setFilters({ ...filters, [chip.key]: "" })} className="inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full bg-accent-soft px-3.5 text-sm font-medium text-accent hover:bg-accent-soft">
              <span className="truncate">{chip.label}</span><X size={14} aria-hidden className="shrink-0" />
            </button>
          ))}
        </div>
      )}

      <div className={docked && panel.openId ? "grid grid-cols-[minmax(0,1fr)_30rem] items-start gap-6" : ""}>
        <div className="min-w-0">{content()}</div>
        {docked && <TaskPanel docked taskId={panel.openId} api={api} onOpen={panel.open} onClose={panel.close} />}
      </div>

      <TaskFiltersDialog open={filterOpen} onClose={() => setFilterOpen(false)} filters={filters} onChange={setFilters} mine={tab === "mine"} onTab={setTab} count={count} api={api} />
      {createOpen && !api.loading && <TaskCreate api={api} clientId={params.get("create") === "1" ? params.get("client") ?? undefined : undefined} onClose={closeCreate} onCreated={(id, repeated) => { if (tab === "done") setTab("team"); if (repeated) panel.open(id); }} />}
      {!docked && <TaskPanel taskId={panel.openId} api={api} onOpen={panel.open} onClose={panel.close} />}
    </PageShell>
  );
}
