"use client";

import { useState } from "react";
import { useKeptText } from "@/hooks/useKeptText";
import { Check, Plus, Trash2 } from "lucide-react";
import { Skeleton } from "@/components/Skeleton";
import { useData } from "@/lib/data/use-data";
import { neonRequest } from "@/lib/neon/client";
import { useRole } from "@/components/RoleProvider";
import type { TaskChecklistItem } from "@/lib/types";

function calcProgress(items: TaskChecklistItem[]) {
  if (!items.length) return 0;
  const done = items.filter((i) => i.done).length;
  return Math.round((done / items.length) * 100);
}

export function TaskChecklist({ taskId }: { taskId: string }) {
  const { can } = useRole();
  const canEdit = can("manage_tasks");
  const { data, error: loadError, loading, patch, reload } = useData<{ items: TaskChecklistItem[] }>(
    `/api/neon/checklist?taskId=${encodeURIComponent(taskId)}`,
  );
  const items = data?.items ?? [];
  const [newTitle, setNewTitle] = useKeptText(`checklist:${taskId}`);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  /** เปลี่ยนบนจอทันที แล้วคิดความคืบหน้าของงานจากรายการที่ติ๊กแล้ว */
  async function update(change: (current: TaskChecklistItem[]) => TaskChecklistItem[], write: () => Promise<unknown>) {
    setError("");
    const shown = patch((current) => ({ items: change(current.items) }));
    try {
      const next = (await shown)?.items ?? change(items);
      await write();
      await neonRequest("/api/neon/tasks", { method: "PATCH", body: JSON.stringify({ id: taskId, progress: calcProgress(next) }) });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "บันทึกรายการตรวจไม่สำเร็จ");
      void reload();
    }
  }

  async function addItem(event: React.FormEvent) {
    event.preventDefault();
    const title = newTitle.trim();
    if (!title || adding) return;
    setAdding(true);
    setError("");
    try {
      const { item } = await neonRequest<{ item: TaskChecklistItem }>("/api/neon/checklist", {
        method: "POST",
        body: JSON.stringify({ task_id: taskId, title, sort_order: items.length }),
      });
      setNewTitle("");
      await update((current) => [...current, item], async () => undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "เพิ่มรายการตรวจไม่สำเร็จ");
    }
    setAdding(false);
  }

  function toggleItem(item: TaskChecklistItem) {
    void update((current) => current.map((row) => (row.id === item.id ? { ...row, done: !item.done } : row)), () => neonRequest("/api/neon/checklist", { method: "PATCH", body: JSON.stringify({ id: item.id, done: !item.done }) }));
  }

  function removeItem(id: string) {
    void update((current) => current.filter((row) => row.id !== id), () =>
      neonRequest("/api/neon/checklist", { method: "DELETE", body: JSON.stringify({ id }) }));
  }

  if (loading) return <Skeleton className="h-11 w-full" />;
  if (!canEdit && !items.length) return null;

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-muted">
        รายการตรวจ{items.length > 0 && ` (${items.filter((item) => item.done).length}/${items.length})`}
      </p>
      {(error || loadError) && <p role="alert" className="text-sm text-(--status-red-fg)">{error || loadError?.message}</p>}
      <div className="space-y-1.5">
        {items.map((item) => (
          <div key={item.id} className="flex items-center rounded-xl border border-border bg-background pr-1">
            <button
              type="button"
              role="checkbox"
              aria-checked={item.done}
              onClick={() => toggleItem(item)}
              disabled={!canEdit}
              className="flex min-h-11 min-w-0 flex-1 touch-manipulation items-center gap-3 px-3 py-2 text-left disabled:cursor-default"
            >
              <span
                className={`flex size-5 shrink-0 items-center justify-center rounded-md border ${
                  item.done ? "check-pop border-(--status-green-fg) bg-(--status-green-bg) text-(--status-green-fg)" : "border-muted"
                }`}
              >
                {item.done && <Check size={13} aria-hidden />}
              </span>
              <span className={`text-sm wrap-anywhere ${item.done ? "text-muted line-through" : ""}`}>{item.title}</span>
            </button>
            {canEdit && (
              <button
                type="button"
                onClick={() => removeItem(item.id)}
                className="flex min-h-11 min-w-11 touch-manipulation items-center justify-center rounded-xl text-muted hover:text-(--status-red-fg)"
                aria-label={`ลบ ${item.title}`}
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        ))}
      </div>
      {canEdit && (
        <form onSubmit={addItem} className="flex gap-2">
          <input
            value={newTitle}
            onChange={(event) => setNewTitle(event.target.value)}
            placeholder="เพิ่มรายการตรวจ"
            aria-label="เพิ่มรายการตรวจ"
            maxLength={500}
            className="min-h-11 min-w-0 flex-1 rounded-xl border border-border bg-background px-3 py-2 text-base"
          />
          <button
            type="submit"
            disabled={!newTitle.trim() || adding}
            className="flex min-h-11 min-w-11 items-center justify-center rounded-xl bg-accent-soft text-accent disabled:opacity-40"
            aria-label="เพิ่มรายการ"
          >
            <Plus size={16} />
          </button>
        </form>
      )}
    </div>
  );
}
