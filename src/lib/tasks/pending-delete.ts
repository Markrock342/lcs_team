"use client";

import { useSyncExternalStore } from "react";
import { NeonRequestError, neonRequest } from "@/lib/neon/client";

/** นานเท่าข้อความ "เลิกทำ" ที่ยังอยู่บนจอ ลบจริงหลังจากนั้น */
export const UNDO_DELETE_MS = 8_500;

const NONE: ReadonlySet<string> = new Set();
let hidden: ReadonlySet<string> = NONE;
const waiting = new Map<string, { timer: ReturnType<typeof setTimeout>; run: () => void }>();
const listeners = new Set<() => void>();

function setHidden(id: string, on: boolean) {
  const next = new Set(hidden);
  if (on) next.add(id);
  else next.delete(id);
  hidden = next;
  listeners.forEach((notify) => notify());
}

/** ปิดหน้าก่อนครบเวลา ให้ลบทันทีตามที่ผู้ใช้สั่งไว้ */
function flush() {
  for (const { run } of [...waiting.values()]) run();
}

/** ซ่อนงานทันทีแล้วลบจริงทีหลัง จึงเลิกทำได้ครบทั้งงานย่อย เช็กลิสต์ และไฟล์ */
export function scheduleDelete(id: string, onFail: (message: string) => void) {
  if (waiting.has(id)) return;
  const run = () => {
    const item = waiting.get(id);
    if (!item) return;
    clearTimeout(item.timer);
    waiting.delete(id);
    neonRequest("/api/neon/tasks", { method: "DELETE", body: JSON.stringify({ id }), keepalive: true }).catch((error: unknown) => {
      if (error instanceof NeonRequestError && error.status === 404) return;
      setHidden(id, false);
      onFail(error instanceof Error ? error.message : "ลบงานไม่สำเร็จ");
    });
  };
  if (!waiting.size) window.addEventListener("pagehide", flush);
  waiting.set(id, { run, timer: setTimeout(run, UNDO_DELETE_MS) });
  setHidden(id, true);
}

/** คืน false เมื่อสายเกินไป งานถูกลบไปแล้ว */
export function cancelDelete(id: string): boolean {
  const item = waiting.get(id);
  if (!item) return false;
  clearTimeout(item.timer);
  waiting.delete(id);
  setHidden(id, false);
  return true;
}

export function usePendingDeletes(): ReadonlySet<string> {
  return useSyncExternalStore(
    (notify) => { listeners.add(notify); return () => listeners.delete(notify); },
    () => hidden,
    () => NONE,
  );
}
