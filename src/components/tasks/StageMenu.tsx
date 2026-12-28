"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";
import { Modal } from "@/components/ui";
import { StageRing, stageIndex } from "@/components/StageRing";
import { useWide } from "@/hooks/useWide";
import { TASK_COLUMNS } from "@/lib/constants";
import type { Task, TaskStatus } from "@/lib/types";

const HEIGHT = 200;

function Choices({ task, onPick }: { task: Task; onPick: (to: TaskStatus) => void }) {
  const at = stageIndex(task.status);
  return TASK_COLUMNS.map((column, index) => (
    <button
      key={column.key}
      type="button"
      aria-pressed={index === at}
      onClick={() => onPick(column.to)}
      className="flex min-h-13 w-full touch-manipulation items-center gap-3 rounded-lg px-3 text-left text-base hover:bg-card-hover aria-pressed:font-semibold lg:min-h-10 lg:text-sm"
    >
      <StageRing status={column.to} /> <span className="flex-1">{column.label}</span>
      {index === at && <Check size={17} aria-hidden className="text-accent" />}
    </button>
  ));
}

/** เลือกขั้นงาน: จอคอมเป็นเมนูข้างวง มือถือเป็นแผ่นจากล่าง */
export function StageMenu({ task, at, onClose, onPick }: { task: Task; at: DOMRect; onClose: () => void; onPick: (to: TaskStatus) => void }) {
  const wide = useWide("(min-width: 64rem)");
  const pick = (to: TaskStatus) => { onClose(); onPick(to); };
  // วางนอกรายการ กรอบของรายการจึงไม่ตัดแผ่น
  if (!wide) return createPortal(<Modal open onClose={onClose} title="ย้ายงานไปขั้นไหน"><div className="-mx-2"><p className="truncate px-3 pb-2 text-sm text-muted">{task.title}</p><Choices task={task} onPick={pick} /></div></Modal>, document.body);
  return <Floating at={at} label={`ย้ายขั้น ${task.title}`} onClose={onClose}><Choices task={task} onPick={pick} /></Floating>;
}

function Floating({ at, label, onClose, children }: { at: DOMRect; label: string; onClose: () => void; children: React.ReactNode }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const box = boxRef.current;
    box?.querySelector<HTMLElement>("[aria-pressed=true]")?.focus();
    const close = () => closeRef.current();
    function onPointer(event: PointerEvent) { if (!box?.contains(event.target as Node) && !before?.contains(event.target as Node)) close(); }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); }
      if (event.key === "Tab") close();
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      const items = [...(box?.querySelectorAll("button") ?? [])];
      const now = items.indexOf(document.activeElement as HTMLButtonElement);
      items[(now + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
    }
    document.addEventListener("pointerdown", onPointer);
    // จับก่อนแผงที่อยู่ข้างใต้ กด Esc แล้วปิดเฉพาะเมนู
    document.addEventListener("keydown", onKey, true);
    // การเลื่อนที่ค้างมาจากก่อนกด ไม่นับว่าเลื่อนหนี
    const settled = setTimeout(() => window.addEventListener("scroll", close, { passive: true, capture: true }), 150);
    return () => {
      clearTimeout(settled);
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", close, { capture: true });
      if (!document.activeElement || document.activeElement === document.body) before?.focus({ preventScroll: true });
    };
  }, []);

  const top = at.bottom + 4 + HEIGHT > window.innerHeight ? at.top - HEIGHT : at.bottom + 4;
  return createPortal(
    <div ref={boxRef} role="dialog" aria-label={label} style={{ top, left: Math.min(at.left, window.innerWidth - 220) }} className="menu-pop fixed z-60 w-52 rounded-2xl border border-border bg-card p-1.5 shadow-(--shadow-float)">
      {children}
    </div>,
    document.body,
  );
}
