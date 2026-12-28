"use client";

import Link from "next/link";
import { ClipboardList, Pin } from "lucide-react";
import { Avatar } from "@/components/ui";
import { formatPresenceStatus } from "@/lib/presence";
import type { Message, Profile } from "@/lib/types";

const SHOWN = 5;

function Part({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section className="border-b border-border py-3 last:border-b-0">
      <h2 className="flex items-baseline justify-between px-4 pb-1 font-semibold">{title}{count !== undefined && <span className="text-sm font-normal tabular-nums text-muted">{count}</span>}</h2>
      {children}
    </section>
  );
}

/** ของที่ต้องหยิบบ่อยในห้อง เห็นข้างบทสนทนาเมื่อจอกว้างพอ */
export function RoomSide({ pinned, messages, people, online, dm, canMakeTask, onPin, onPerson }: {
  pinned: (Pick<Message, "id" | "content" | "file_name"> & { sender?: { display_name: string } | null })[];
  messages: Message[];
  people: Profile[];
  online: Set<string>;
  dm: boolean;
  canMakeTask: boolean;
  onPin: (id: string) => void;
  onPerson: (id: string) => void;
}) {
  const tasks = [...new Map(messages.filter((message) => message.linked_task && !message.deleted_at).map((message) => [message.linked_task!.id, message.linked_task!])).values()].reverse();
  const crowd = [...people].sort((a, b) => Number(online.has(b.id)) - Number(online.has(a.id)) || a.display_name.localeCompare(b.display_name, "th"));
  return (
    <aside aria-label="ข้อมูลห้อง" className="hidden w-80 shrink-0 overflow-y-auto border-l border-border min-[100rem]:block">
      <Part title="ปักหมุด" count={pinned.length || undefined}>
        {pinned.length ? (
          <ul>{pinned.slice(-SHOWN).reverse().map((message) => (
            <li key={message.id}><button type="button" onClick={() => onPin(message.id)} className="flex w-full items-start gap-2.5 px-4 py-2 text-left text-sm hover:bg-card-hover"><Pin size={15} aria-hidden className="mt-0.5 shrink-0 text-muted" /><span className="min-w-0"><span className="line-clamp-2 wrap-anywhere">{message.content || message.file_name || "ข้อความที่ปักหมุด"}</span>{message.sender && <span className="block truncate text-xs text-muted">{message.sender.display_name}</span>}</span></button></li>
          ))}</ul>
        ) : <p className="px-4 text-sm text-muted">ปักหมุดข้อความสำคัญไว้หยิบง่าย</p>}
      </Part>
      <Part title="งานจากห้องนี้" count={tasks.length || undefined}>
        {tasks.length ? (
          <ul>{tasks.slice(0, SHOWN).map((task) => (
            <li key={task.id}><Link href={`/tasks?open=${task.id}`} className="flex min-h-10 items-center gap-2.5 px-4 py-1.5 text-sm hover:bg-card-hover hover:text-accent"><ClipboardList size={15} aria-hidden className="shrink-0 text-muted" /><span className="min-w-0 truncate">{task.title}</span></Link></li>
          ))}</ul>
        ) : <p className="px-4 text-sm text-muted">{canMakeTask ? "สร้างงานจากข้อความได้ที่ปุ่มจุดข้างข้อความ" : "ยังไม่มีงานที่สร้างจากห้องนี้"}</p>}
      </Part>
      {!dm && (
        <Part title="คนในทีม" count={crowd.length}>
          <ul>{crowd.map((person) => {
            const here = online.has(person.id);
            return (
              <li key={person.id}>
                <button type="button" onClick={() => onPerson(person.id)} aria-label={`คุยกับ ${person.display_name}`} className="flex min-h-10 w-full items-center gap-2.5 px-4 py-1.5 text-left text-sm hover:bg-card-hover">
                  <Avatar name={person.display_name} src={person.avatar_url} size="sm" />
                  <span className="min-w-0 flex-1 truncate">{person.display_name}</span>
                  <span className={`shrink-0 text-xs ${here ? "text-(--status-green-fg)" : "text-muted"}`}>{here ? "ออนไลน์" : formatPresenceStatus(person.last_seen_at)}</span>
                </button>
              </li>
            );
          })}</ul>
        </Part>
      )}
    </aside>
  );
}
