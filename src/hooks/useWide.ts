"use client";

import { useSyncExternalStore } from "react";

/** ตรงกับเงื่อนไขขนาดจอไหม ใช้เมื่อโครงต่างกันจน CSS อย่างเดียวไม่พอ */
export function useWide(query: string) {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
