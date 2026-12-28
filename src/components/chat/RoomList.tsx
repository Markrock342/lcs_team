"use client";

import { BellOff, Hash, Plus } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/ui";
import { SegmentedTabs, TabAction } from "@/components/mobile-ui";
import { isChatMuted } from "@/lib/chat-mute";
import { shortTime } from "@/lib/chat/messages";
import { isPrivate, lastLine, listPeople, sortRooms, type Room, type Sidebar } from "@/lib/chat/rooms";
import { formatPresenceStatus } from "@/lib/presence";
import type { Profile } from "@/lib/types";

function Row({ active, unread, muted, failed, icon, title, line, time, onClick }: { active: boolean; unread: number; muted: boolean; failed: boolean; icon: React.ReactNode; title: string; line: string; time?: string; onClick: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} aria-current={active || undefined} className={`flex min-h-14 w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${active ? "bg-accent-soft" : "hover:bg-card-hover active:bg-card-hover"}`}>
        {icon}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className={`truncate lg:text-sm ${unread ? "font-semibold" : "font-medium"}`}>{title}</span>
            {muted && <BellOff size={13} aria-label="ปิดแจ้งเตือน" className="shrink-0 text-muted" />}
          </span>
          <span className={`block truncate text-sm ${failed ? "font-medium text-(--status-red-fg)" : unread ? "text-foreground" : "text-muted"}`}>{failed ? "มีข้อความส่งไม่สำเร็จ" : line}</span>
        </span>
        <span className="flex shrink-0 flex-col items-end gap-1 text-xs text-muted">
          {time}
          {unread > 0 && <span className="min-w-5 rounded-full bg-accent px-1.5 text-center font-semibold text-on-accent"><span className="sr-only">ยังไม่อ่าน </span>{unread > 99 ? "99+" : unread}</span>}
        </span>
      </button>
    </li>
  );
}

export function RoomList({ sidebar, profiles, me, active, failed, onRoom, onPerson, onCreate }: {
  sidebar: Sidebar;
  profiles: Profile[];
  me: string;
  active: Room | null;
  /** ห้องที่มีข้อความของฉันส่งไม่สำเร็จ */
  failed: Set<string>;
  onRoom: (room: Room) => void;
  onPerson: (userId: string) => void;
  onCreate: () => void;
}) {
  const { channels, counts } = sidebar;
  const [picked, setPicked] = useState<{ tab: "rooms" | "people"; at?: string } | null>(null);
  // เปิดห้องจากลิงก์ แถบจะตามไปอยู่ฝั่งที่ห้องนั้นอยู่ จนกว่าจะเลือกเอง
  const tab = picked && picked.at === active?.id ? picked.tab : active && isPrivate(active) ? "people" : "rooms";
  const rooms = sortRooms(channels, counts);
  const people = listPeople(profiles, channels, counts, me);
  const online = new Set(sidebar.online);
  const waiting = (list: number[]) => list.filter(Boolean).length || undefined;

  return (
    <>
      {!active && <h1 className="sr-only">แชททีม</h1>}
      <div className="flex min-h-14 items-center gap-2 border-b border-border px-3 max-lg:py-2">
        <div className="min-w-0 flex-1 *:w-full">
          <SegmentedTabs
            label="ประเภทการสนทนา"
            active={tab}
            onChange={(next) => setPicked({ tab: next, at: active?.id })}
            tabs={[
              { key: "rooms", label: "ห้อง", count: waiting(rooms.map((room) => counts[room.id] ?? 0)) },
              { key: "people", label: "คน", count: waiting(people.map((person) => person.unread)) },
            ]}
          />
        </div>
        <button type="button" onClick={onCreate} aria-label="สร้างห้อง" title="สร้างห้อง" className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-card-hover hover:text-accent max-lg:hidden"><Plus size={19} /></button>
        <TabAction label="สร้างห้อง" icon={<Plus size={20} />} onClick={onCreate} />
      </div>
      <nav aria-label={tab === "rooms" ? "ห้อง" : "คน"} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        <ul className="space-y-0.5">
          {tab === "rooms" ? rooms.map((room) => (
            <Row
              key={room.id}
              active={room.id === active?.id}
              unread={counts[room.id] ?? 0}
              muted={isChatMuted(room)}
              failed={failed.has(room.id)}
              icon={<span className="flex w-9 shrink-0 justify-center text-muted"><Hash size={19} aria-hidden /></span>}
              title={room.name}
              line={lastLine(room.last_message, me) || room.description || "ยังไม่มีข้อความ"}
              time={room.last_message ? shortTime(room.last_message.created_at) : undefined}
              onClick={() => onRoom(room)}
            />
          )) : people.map(({ profile, room, unread }) => {
            const here = online.has(profile.id);
            return (
              <Row
                key={profile.id}
                active={Boolean(room) && room!.id === active?.id}
                unread={unread}
                muted={Boolean(room) && isChatMuted(room!)}
                failed={Boolean(room) && failed.has(room!.id)}
                icon={<span className="relative"><Avatar name={profile.display_name} src={profile.avatar_url} /><span className={`absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-card ${here ? "bg-(--status-green-fg)" : "bg-muted"}`} /><span className="sr-only">{here ? "ออนไลน์" : "ออฟไลน์"}</span></span>}
                title={profile.display_name}
                line={lastLine(room?.last_message, me, false) || (here ? "ออนไลน์" : formatPresenceStatus(profile.last_seen_at))}
                time={room?.last_message ? shortTime(room.last_message.created_at) : undefined}
                onClick={() => onPerson(profile.id)}
              />
            );
          })}
        </ul>
        {tab === "people" && !people.length && <p className="px-3 py-8 text-center text-sm text-muted">ยังไม่มีสมาชิกคนอื่นในทีม</p>}
      </nav>
    </>
  );
}
