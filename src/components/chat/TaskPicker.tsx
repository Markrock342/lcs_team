"use client";

import { useState } from "react";
import { ErrorState, Input, Modal } from "@/components/ui";
import { ListSkeleton } from "@/components/Skeleton";
import { useData } from "@/lib/data/use-data";
import type { Task } from "@/lib/types";

const MAX = 30;

/** เลือกงานที่ยังไม่เสร็จมาแนบกับข้อความ */
export function TaskPicker({ onPick, onClose }: { onPick: (task: { id: string; title: string }) => void; onClose: () => void }) {
  const { data, error, loading, reload } = useData<{ tasks: Task[] }>("/api/neon/tasks");
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const tasks = (data?.tasks ?? []).filter((task) => task.status !== "done" && (!term || task.title.toLowerCase().includes(term) || task.client?.name?.toLowerCase().includes(term)));

  return (
    <Modal open onClose={onClose} title="แนบงาน">
      <div className="space-y-3">
        <Input data-autofocus label="ค้นหางาน" type="search" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} placeholder="ชื่องานหรือโปรเจกต์" />
        {loading ? <ListSkeleton rows={4} /> : error && !data ? <ErrorState title="โหลดงานไม่สำเร็จ" description={error.message} onRetry={() => void reload()} /> : (
          <ul>
            {tasks.slice(0, MAX).map((task) => (
              <li key={task.id}>
                <button type="button" onClick={() => onPick({ id: task.id, title: task.title })} className="block min-h-12 w-full rounded-xl px-3 py-2 text-left hover:bg-card-hover">
                  <span className="block font-medium">{task.title}</span>
                  {task.client?.name && <span className="block text-sm text-muted">{task.client.name}</span>}
                </button>
              </li>
            ))}
            {!tasks.length && <li className="py-6 text-center text-sm text-muted">{term ? "ไม่พบงานที่ตรงกับคำค้น" : "ไม่มีงานที่ยังไม่เสร็จ"}</li>}
            {tasks.length > MAX && <li className="px-3 py-2 text-sm text-muted">พบ {tasks.length} งาน พิมพ์เพิ่มเพื่อให้แคบลง</li>}
          </ul>
        )}
      </div>
    </Modal>
  );
}
