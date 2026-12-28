"use client";

import { Button, Input, Modal, Select } from "@/components/ui";
import { FormDisclosure } from "@/components/form-ui";
import { SavedViewsBar } from "@/components/workspace/SavedViewsBar";
import { TASK_COLUMNS, TASK_PRIORITY_LABELS } from "@/lib/constants";
import { NO_ASSIGNEE, NO_FILTERS, columnOf, type TaskColumnKey, type TaskFilters } from "@/lib/tasks/rules";
import type { TaskStatus } from "@/lib/types";
import type { TasksApi } from "./use-tasks";

/** ค่าในลิงก์และมุมมองที่บันทึกไว้เป็นสถานะเดิม แปลงเป็นช่องที่แสดง */
export function columnFromStatus(status: string | null | undefined): "" | TaskColumnKey {
  const known = TASK_COLUMNS.some((column) => column.statuses.includes(status as TaskStatus));
  return known ? columnOf(status as TaskStatus).key : "";
}

export function TaskFiltersDialog({ open, onClose, filters, onChange, mine, onTab, count, api }: {
  open: boolean;
  onClose: () => void;
  filters: TaskFilters;
  onChange: (filters: TaskFilters) => void;
  mine: boolean;
  onTab: (tab: "mine" | "team" | "done") => void;
  count: number;
  api: TasksApi;
}) {
  const set = (changes: Partial<TaskFilters>) => onChange({ ...filters, ...changes });
  return (
    <Modal open={open} onClose={onClose} title="ตัวกรอง">
      <div className="space-y-4">
        <div className="lg:hidden"><Input label="ค้นหางาน" type="search" placeholder="ชื่องานหรือโปรเจกต์" value={filters.query} onChange={(event) => set({ query: event.target.value })} /></div>
        <Select label="โปรเจกต์" value={filters.client} onChange={(event) => set({ client: event.target.value })}>
          <option value="">ทุกโปรเจกต์</option>
          {api.clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
        </Select>
        {!mine && (
          <Select label="ผู้รับผิดชอบ" value={filters.assignee} onChange={(event) => set({ assignee: event.target.value })}>
            <option value="">ทุกคน</option>
            <option value={NO_ASSIGNEE}>ยังไม่มีผู้รับผิดชอบ</option>
            {api.people.map((person) => <option key={person.id} value={person.id}>{person.display_name}</option>)}
          </Select>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Select label="สถานะ" value={filters.column} onChange={(event) => set({ column: event.target.value as TaskFilters["column"] })}>
            <option value="">ทุกสถานะ</option>
            {TASK_COLUMNS.filter((column) => column.key !== "done").map((column) => <option key={column.key} value={column.key}>{column.label}</option>)}
          </Select>
          <Select label="ความสำคัญ" value={filters.priority} onChange={(event) => set({ priority: event.target.value })}>
            <option value="">ทุกระดับ</option>
            {Object.entries(TASK_PRIORITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        </div>
        <FormDisclosure title="มุมมองที่บันทึกไว้" hint="ใช้ตัวกรองชุดเดิมซ้ำได้">
          <SavedViewsBar
            page="tasks"
            filters={{
              status: TASK_COLUMNS.find((column) => column.key === filters.column)?.to ?? "active",
              assignee: mine ? "me" : filters.assignee || "all",
              priority: filters.priority || "all",
              client: filters.client || "all",
            }}
            onApply={(saved) => {
              const pick = (value: string | undefined) => (!value || value === "all" ? "" : value);
              // ให้แท็บตรงกับมุมมอง ไม่อย่างนั้นตัวกรองจะไม่มีผล
              if (saved.status === "done") onTab("done");
              else if (saved.assignee === "me") onTab("mine");
              else if (mine) onTab("team");
              onChange({
                ...NO_FILTERS,
                query: filters.query,
                client: pick(saved.client),
                priority: pick(saved.priority),
                assignee: saved.assignee === "me" ? "" : pick(saved.assignee),
                column: saved.status === "done" ? "" : columnFromStatus(saved.status),
              });
            }}
          />
        </FormDisclosure>
        <div className="flex gap-2 [&>button]:flex-1">
          <Button type="button" variant="secondary" onClick={() => onChange({ ...NO_FILTERS, query: filters.query })}>ล้างตัวกรอง</Button>
          <Button type="button" onClick={onClose}>ดู {count} งาน</Button>
        </div>
      </div>
    </Modal>
  );
}
