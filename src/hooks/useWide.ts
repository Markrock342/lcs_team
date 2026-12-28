"use client";

import { useSyncExternalStore } from "react";

// ตอนพิมพ์ เบราว์เซอร์วัดจากความกว้างกระดาษ ถ้าเปลี่ยนโครงตามตอนนั้น สิ่งที่กำลังพิมพ์จะหายไป
let printing = false;
const kept = new Map<string, boolean>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeprint", () => { printing = true; });
  window.addEventListener("afterprint", () => { printing = false; });
}
function matches(query: string) {
  if (!printing || !kept.has(query)) kept.set(query, window.matchMedia(query).matches);
  return kept.get(query)!;
}

/** ตรงกับเงื่อนไขขนาดจอไหม ใช้เมื่อโครงต่างกันจน CSS อย่างเดียวไม่พอ */
export function useWide(query: string) {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      window.addEventListener("afterprint", notify);
      return () => {
        media.removeEventListener("change", notify);
        window.removeEventListener("afterprint", notify);
      };
    },
    () => matches(query),
    () => false,
  );
}
