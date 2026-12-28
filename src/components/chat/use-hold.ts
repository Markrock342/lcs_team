"use client";

import { useEffect, useRef, type PointerEvent, type TouchEvent } from "react";

const HOLD_MS = 450;

/** กดค้างด้วยนิ้วเพื่อเปิดคำสั่ง ขยับนิ้วแล้วถือว่าเลื่อนจอ · มีปุ่มจุดแทนได้เสมอ */
export function useHold(onHold: (() => void) | undefined) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const from = useRef({ x: 0, y: 0 });
  const held = useRef(false);
  const stop = () => clearTimeout(timer.current);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!onHold) return null;
  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      if (event.pointerType !== "touch" || !event.isPrimary) return stop();
      from.current = { x: event.clientX, y: event.clientY };
      stop();
      held.current = false;
      timer.current = setTimeout(() => { held.current = true; onHold(); }, HOLD_MS);
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      if (Math.hypot(event.clientX - from.current.x, event.clientY - from.current.y) > 10) stop();
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    // แผ่นคำสั่งขึ้นมาอยู่ใต้นิ้วแล้ว ถ้าไม่กันไว้ การยกนิ้วจะกลายเป็นการกดปุ่มในแผ่น
    onTouchEnd(event: TouchEvent<HTMLElement>) {
      if (held.current) event.preventDefault();
      held.current = false;
    },
  };
}
