"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { patchData, useData } from "@/lib/data/use-data";
import { neonRequest } from "@/lib/neon/client";
import { logActivity } from "@/lib/activity";
import { notifyChatUnreadChanged } from "@/lib/chat-workspace";
import { joinPages, unreadIds, type OlderPages } from "@/lib/chat/messages";
import { createOutbox } from "@/lib/chat/outbox";
import type { Sidebar } from "@/lib/chat/rooms";
import { uploadFile } from "@/lib/upload";
import type { Message } from "@/lib/types";

const SIDEBAR = "/api/neon/chat?mode=sidebar";
const PAGE = 80;
type Page = { messages: Message[]; hasMore: boolean; typing?: { id: string; display_name: string }[]; pinned?: Pin[] };
export type Pin = Pick<Message, "id" | "content" | "file_name">;

const roomKey = (roomId: string) => `/api/neon/chat?mode=room&channelId=${roomId}&limit=${PAGE}`;
const threadKey = (roomId: string, rootId: string) => `/api/neon/chat?mode=messages&channelId=${roomId}&threadId=${rootId}`;

export function chatWrite<T = { ok: true }>(method: "POST" | "PATCH" | "DELETE", body: Record<string, unknown>) {
  return neonRequest<T>("/api/neon/chat", { method, body: JSON.stringify(body) });
}

const addTo = (page: Page, message: Message): Page =>
  page.messages.some((row) => row.id === message.id) ? page : { ...page, messages: [...page.messages, message] };

const outbox = createOutbox({
  async upload(file) {
    const result = await uploadFile(file, "chat");
    if (!result.ok) throw new Error(result.error);
    return result.url;
  },
  async post(data) {
    return (await chatWrite<{ message: Message }>("POST", { action: "message", data })).message;
  },
  onSent(message) {
    if (message.thread_id) {
      void patchData<Page>(threadKey(message.channel_id, message.thread_id), (page) => addTo(page, message));
      void patchData<Page>(roomKey(message.channel_id), (page) => ({
        ...page,
        messages: page.messages.map((row) => (row.id === message.thread_id ? { ...row, thread_count: (row.thread_count ?? 0) + 1 } : row)),
      }));
    } else {
      void patchData<Page>(roomKey(message.channel_id), (page) => addTo(page, message));
      const last_message = { created_at: message.created_at, content: message.content, file_name: message.file_name ?? null, sender_id: message.sender_id, sender_name: message.sender?.display_name ?? null };
      void patchData<Sidebar>(SIDEBAR, (current) => ({ ...current, channels: current.channels.map((room) => (room.id === message.channel_id ? { ...room, last_message } : room)) }));
    }
    void logActivity("comment", "message", message.id, "ข้อความแชท");
  },
});
const NONE: ReturnType<typeof outbox.get> = [];
const NO_PINS: Pin[] = [];

export { outbox };

export function useSidebar() {
  return useData<Sidebar>(SIDEBAR, { refreshMs: 30_000 });
}

/** ข้อความของฉันที่ยังส่งไม่ถึง server ทุกห้อง */
export function useUnsent(me: string | undefined) {
  const sending = useSyncExternalStore(outbox.subscribe, outbox.get, () => NONE);
  return useMemo(() => sending.filter((item) => item.userId === me), [sending, me]);
}

/** ข้อความในห้อง ห้องที่เคยเปิดแล้วเห็นของเดิมทันที */
export function useRoom(roomId: string, me: string) {
  const { data, error, loading, reload } = useData<Page>(roomKey(roomId), { refreshMs: 5_000 });
  const [older, setOlder] = useState<OlderPages>();
  const [loadingOlder, setLoadingOlder] = useState(false);
  const joined = useMemo(() => joinPages(older, data?.messages ?? [], data?.hasMore ?? false), [older, data]);
  const sending = useSyncExternalStore(outbox.subscribe, outbox.get, () => NONE);
  const outgoing = useMemo(
    () => sending.filter((item) => item.roomId === roomId && item.userId === me && !joined.items.some((message) => message.id === item.id)),
    [sending, roomId, me, joined],
  );

  async function loadOlder() {
    const first = joined.items[0];
    if (!first || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await neonRequest<Page>(`/api/neon/chat?mode=messages&channelId=${roomId}&before=${first.id}&limit=${PAGE}`, { cache: "no-store" });
      setOlder({ items: [...page.messages, ...joined.items], hasMore: page.hasMore });
    } finally {
      setLoadingOlder(false);
    }
  }

  /** แก้ข้อความเดียวกันทุกที่ที่เห็นอยู่ */
  const patch = useCallback((message: Message, change: (row: Message) => Message) => {
    const apply = (rows: Message[]) => rows.map((row) => (row.id === message.id ? change(row) : row));
    setOlder((pages) => pages && { ...pages, items: apply(pages.items) });
    const onPage = (page: Page) => ({ ...page, messages: apply(page.messages) });
    void patchData<Page>(roomKey(roomId), onPage);
    void patchData<Page>(threadKey(roomId, message.thread_id ?? message.id), onPage);
  }, [roomId]);

  return { messages: joined.items, hasMore: joined.hasMore, typing: data?.typing ?? [], pinned: data?.pinned ?? NO_PINS, outgoing, error, loading, reload, loadOlder, loadingOlder, patch };
}

export function useThread(roomId: string, rootId: string) {
  return useData<Page>(threadKey(roomId, rootId), { refreshMs: 10_000 });
}

/** บอก server ว่าอ่านถึงไหน เฉพาะตอนที่ห้องอยู่บนจอจริง */
export function useMarkRead(roomId: string, messages: Message[], me: string) {
  const sent = useRef("");
  const last = messages.at(-1)?.id;
  const ids = useMemo(() => unreadIds(messages, me), [messages, me]);
  const state = `${last}:${ids.join()}`;

  useEffect(() => {
    if (!last || sent.current === state) return;
    // เปิดห้องทุกครั้งส่งเสมอ เพื่อเคลียร์การแจ้งเตือนของห้องนี้รวมถึงที่มาจากเธรด
    if (sent.current && !ids.length) return;
    let cancelled = false;
    async function send() {
      if (document.visibilityState !== "visible" || sent.current === state) return;
      sent.current = state;
      try {
        const { cleared } = await chatWrite<{ cleared: number }>("POST", { action: "read", data: { channel_id: roomId, last_id: last, ids: ids.slice(-200) } });
        void patchData<Sidebar>(SIDEBAR, (current) => ({ ...current, counts: { ...current.counts, [roomId]: 0 } }));
        // ไม่มีอะไรเปลี่ยนก็ไม่ต้องโหลดการแจ้งเตือนใหม่
        if (ids.length || cleared) notifyChatUnreadChanged();
      } catch {
        if (!cancelled) sent.current = ""; // รอบถัดไปลองใหม่
      }
    }
    void send();
    const onShow = () => void send();
    document.addEventListener("visibilitychange", onShow);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onShow);
    };
  }, [roomId, me, last, ids, state]);
}

/** แจ้งคนอื่นว่ากำลังพิมพ์ ส่งอย่างมากทุก 5 วินาที (สถานะหมดอายุเองใน 8 วินาที) */
export function useTyping(roomId: string) {
  const at = useRef(0);
  const stop = useCallback(() => {
    if (!at.current) return;
    at.current = 0;
    void chatWrite("POST", { action: "stop-typing", data: { channel_id: roomId } }).catch(() => undefined);
  }, [roomId]);
  useEffect(() => stop, [stop]);
  const typing = useCallback(() => {
    if (Date.now() - at.current < 5_000) return;
    at.current = Date.now();
    void chatWrite("POST", { action: "typing", data: { channel_id: roomId } }).catch(() => undefined);
  }, [roomId]);
  return { typing, stop };
}
