"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { MessagesSquare, Plus } from "lucide-react";
import { useRole } from "@/components/RoleProvider";
import { ListSkeleton } from "@/components/Skeleton";
import { Button, EmptyState, ErrorState } from "@/components/ui";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { logActivity } from "@/lib/activity";
import { chatChannelHref } from "@/lib/channels";
import { channelTitle, otherDmUserId } from "@/lib/chat-workspace";
import { defaultRoom, findRoom, isPrivate, type Room } from "@/lib/chat/rooms";
import { useData } from "@/lib/data/use-data";
import type { Channel, Profile } from "@/lib/types";
import { ChatRoom } from "./ChatRoom";
import { RoomForm } from "./RoomForm";
import { RoomList } from "./RoomList";
import { chatWrite, useSidebar, useUnsent } from "./use-chat";

const WIDE = "(min-width: 64rem)";
const LAST_ROOM = "lcs-chat-room";
const NO_PEOPLE: Profile[] = [];

function watchWidth(notify: () => void) {
  const media = window.matchMedia(WIDE);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

function lastRoom() {
  try { return localStorage.getItem(LAST_ROOM); } catch { return null; }
}

export function ChatView() {
  const params = useSearchParams();
  const { profile: me, can } = useRole();
  const { confirm, toast } = useActionFeedback();
  const wide = useSyncExternalStore(watchWidth, () => window.matchMedia(WIDE).matches, () => true);
  const { data: sidebar, error, loading, reload, patch } = useSidebar();
  const { data: team } = useData<{ profiles: Profile[] }>("/api/neon/profiles");
  const [form, setForm] = useState<"create" | "edit" | null>(null);
  const [checked, setChecked] = useState<string | null>(null);
  /** ห้องที่มือถือเปิดจากรายชื่อ กดกลับแล้วจึงถอยประวัติได้ */
  const pushed = useRef<string | null>(null);
  const unsent = useUnsent(me?.id);
  const profiles = team?.profiles ?? NO_PEOPLE;
  const rooms = sidebar?.channels ?? [];
  const wanted = params.get("channel");
  const person = params.get("dm");
  // ห้องที่เปิดมาจาก URL เท่านั้น มือถือที่ไม่มีห้องใน URL จึงเห็นรายชื่อและไม่ถูกนับว่าอ่าน
  const found = findRoom(wanted, rooms);
  // ลิงก์ไปห้องที่เพิ่งสร้าง: โหลดรายชื่อใหม่ก่อน ไม่พาไปห้องอื่นให้พิมพ์ผิดห้อง
  const looking = Boolean(sidebar && wanted && !found && checked !== wanted);
  const active = found ?? (wide && !person && !looking ? defaultRoom(rooms, lastRoom()) : null);

  useEffect(() => {
    if (!active) return;
    try { localStorage.setItem(LAST_ROOM, active.id); } catch { /* จำไม่ได้ก็เปิดห้องกลางแทน */ }
  }, [active]);

  useEffect(() => {
    if (!looking) return;
    let cancelled = false;
    void reload().finally(() => { if (!cancelled) setChecked(wanted); });
    return () => { cancelled = true; };
  }, [looking, wanted, reload]);

  // ใส่ห้องที่เห็นลงใน URL เพื่อให้ส่วนแจ้งเตือนรู้ว่ากำลังอ่านห้องไหน
  const activeId = active?.id;
  useEffect(() => {
    if (activeId && !found && !person) window.history.replaceState(null, "", chatChannelHref(activeId));
  }, [activeId, found, person]);

  const waiting = unsent.length > 0;
  useEffect(() => {
    if (!waiting) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [waiting]);

  function show(id: string | null) {
    const url = id ? chatChannelHref(id) : "/chat";
    if (id && !wide && !wanted) {
      pushed.current = id;
      window.history.pushState(null, "", url);
    } else if (!id && pushed.current && pushed.current === wanted) {
      pushed.current = null;
      window.history.back();
    } else window.history.replaceState(null, "", url);
  }

  function keep(channel: Channel) {
    void patch((current) => ({
      ...current,
      channels: current.channels.some((room) => room.id === channel.id)
        ? current.channels.map((room) => (room.id === channel.id ? { ...room, ...channel } : room))
        : [...current.channels, channel],
    }));
  }

  async function openPerson(userId: string) {
    const existing = rooms.find((room) => isPrivate(room) && me && otherDmUserId(room, me.id) === userId);
    if (existing) return show(existing.id);
    try {
      const { channel } = await chatWrite<{ channel: Channel }>("POST", { action: "dm", data: { other_user_id: userId } });
      keep(channel);
      show(channel.id);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "เปิดข้อความส่วนตัวไม่สำเร็จ ลองอีกครั้ง");
    }
  }

  // ลิงก์ ?dm=<คน> จากหน้าอื่น เปิดห้องส่วนตัวให้เลย
  const openedFor = useRef<string | null>(null);
  const openLink = useRef(openPerson);
  useEffect(() => { openLink.current = openPerson; });
  const ready = Boolean(sidebar && me);
  useEffect(() => {
    if (!person || !ready || openedFor.current === person) return;
    openedFor.current = person;
    void openLink.current(person);
  }, [person, ready]);

  async function removeRoom(room: Room) {
    if (!(await confirm({ title: "ลบห้อง", message: `ลบห้อง #${room.name} ข้อความทั้งหมดในห้องจะหายไปและกู้คืนไม่ได้`, confirmLabel: "ลบห้อง", danger: true }))) return;
    try {
      await chatWrite("DELETE", { target: "channel", id: room.id });
      void logActivity("delete", "channel", room.id, room.name);
      void patch((current) => ({ ...current, channels: current.channels.filter((row) => row.id !== room.id) }));
      show(null);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "ลบห้องไม่สำเร็จ ลองอีกครั้ง");
    }
  }

  if (error && !sidebar) return <div className="flex-1 p-4"><ErrorState title="เปิดแชทไม่สำเร็จ" description={error.message} onRetry={() => void reload()} /></div>;
  if (loading || looking || !sidebar || !me) return <div className="flex-1 p-4"><ListSkeleton rows={7} label="กำลังเปิดแชท" /></div>;

  const title = active ? channelTitle(active, profiles, me.id) : "";
  const other = active && isPrivate(active) ? profiles.find((profile) => profile.id === otherDmUserId(active, me.id)) ?? null : null;
  const roomForm = form && (
    <RoomForm
      room={form === "edit" && active ? active : undefined}
      taken={rooms.map((room) => room.name)}
      onClose={() => setForm(null)}
      onSaved={(channel) => { keep(channel); setForm(null); show(channel.id); }}
    />
  );

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      <aside aria-label="รายชื่อการสนทนา" className={`${active ? "max-lg:hidden" : ""} flex min-h-0 w-full flex-col lg:w-75 lg:shrink-0 lg:border-r lg:border-border lg:bg-background`}>
        <RoomList sidebar={sidebar} profiles={profiles} me={me.id} active={active} failed={new Set(unsent.filter((item) => item.status === "failed").map((item) => item.roomId))} onRoom={(room) => show(room.id)} onPerson={(id) => void openPerson(id)} onCreate={() => setForm("create")} />
      </aside>
      {active ? (
        <ChatRoom
          key={active.id}
          room={active}
          title={title}
          person={other}
          me={me}
          profiles={profiles}
          online={sidebar.online}
          onPerson={(id) => void openPerson(id)}
          canCreateTask={can("manage_tasks")}
          jumpTo={wanted === active.id || wanted === active.name ? params.get("msg") : null}
          onBack={() => show(null)}
          onEdit={() => setForm("edit")}
          onDelete={() => void removeRoom(active)}
          onMuted={(preference) => keep({ ...active, ...preference })}
        />
      ) : (
        <div className="flex flex-1 items-center justify-center max-lg:hidden">
          <EmptyState icon={<MessagesSquare size={26} />} title={rooms.length ? "เลือกห้องเพื่อเริ่มคุย" : "ยังไม่มีห้อง"} description="สร้างห้องตามโปรเจกต์หรือเรื่องที่คุย ทุกคนในทีมเข้าดูได้" action={<Button onClick={() => setForm("create")}><Plus size={17} /> สร้างห้อง</Button>} />
        </div>
      )}
      {roomForm}
    </div>
  );
}
