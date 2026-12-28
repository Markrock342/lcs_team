"use client";

import { useRef, type PointerEvent, type RefObject } from "react";

const TRIGGER = 88;

/** ปัดแถวไปทางขวาด้วยนิ้วเพื่อทำขั้นถัดไป มีปุ่มในแถวแทนได้เสมอ */
export function useSwipeRight(rowRef: RefObject<HTMLElement | null>, onSwipe: (() => void) | undefined) {
  const start = useRef<{ x: number; y: number; moved: number } | null>(null);
  if (!onSwipe) return {};

  function settle(run: boolean) {
    const row = rowRef.current;
    start.current = null;
    if (row) {
      row.style.transition = "";
      row.style.transform = "";
    }
    if (run) onSwipe?.();
  }

  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.pointerType === "touch" && event.isPrimary) start.current = { x: event.clientX, y: event.clientY, moved: 0 };
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const from = start.current;
      const row = rowRef.current;
      if (!from || !row) return;
      const x = event.clientX - from.x;
      if (!from.moved) {
        if (Math.abs(event.clientY - from.y) > 10) { start.current = null; return; }
        if (x < 12) return;
        row.setPointerCapture(event.pointerId);
      }
      from.moved = Math.max(1, x);
      row.style.transition = "none";
      row.style.transform = `translateX(${Math.max(0, Math.min(x, 140))}px)`;
    },
    onPointerUp() { if (start.current?.moved) settle(start.current.moved >= TRIGGER); else start.current = null; },
    onPointerCancel() { if (start.current?.moved) settle(false); else start.current = null; },
  };
}
