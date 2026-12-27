"use client";

import { useSyncExternalStore } from "react";

const EVENT = "lcs:choice";

/** จำตัวเลือกการแสดงผลของเครื่องนี้ (ไม่ใช่ข้อมูลงาน) */
export function useStoredChoice<T extends string>(key: string, options: readonly T[], fallback: T) {
  const value = useSyncExternalStore(
    (notify) => {
      window.addEventListener(EVENT, notify);
      return () => window.removeEventListener(EVENT, notify);
    },
    () => {
      try {
        const saved = localStorage.getItem(key) as T | null;
        return saved && options.includes(saved) ? saved : fallback;
      } catch {
        return fallback;
      }
    },
    () => fallback,
  );
  const set = (next: T) => {
    try { localStorage.setItem(key, next); } catch { /* โหมดส่วนตัวเขียนไม่ได้ ใช้ค่าเริ่มต้นต่อไป */ }
    window.dispatchEvent(new Event(EVENT));
  };
  return [value, set] as const;
}
