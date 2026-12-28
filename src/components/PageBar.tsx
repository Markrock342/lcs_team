"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { createPortal } from "react-dom";

export type PageBarState = {
  /** ชื่อบนแถบมือถือ เมื่อไม่ใช่ชื่อเมนู เช่น ชื่อโปรเจกต์ */
  title?: string;
  /** หน้าลึก: ปุ่มกลับไปที่นี่ และซ่อนแถบล่าง */
  back?: string;
};

const SetPageBar = createContext<(state: PageBarState | null) => void>(() => {});
const PageBar = createContext<PageBarState | null>(null);
const MenuSlot = createContext<HTMLElement | null>(null);
const SetMenuSlot = createContext<(node: HTMLElement | null) => void>(() => {});

export function PageBarProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PageBarState | null>(null);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <SetPageBar value={setState}>
      <SetMenuSlot value={setSlot}>
        <MenuSlot value={slot}><PageBar value={state}>{children}</PageBar></MenuSlot>
      </SetMenuSlot>
    </SetPageBar>
  );
}

export const usePageBar = () => useContext(PageBar);

/** ที่ว่างบนแถบมือถือสำหรับเมนูจุดของหน้า */
export function PageMenuSlot() {
  const setSlot = useContext(SetMenuSlot);
  return <span ref={setSlot} className="contents" />;
}

export function PageMenu({ children }: { children: React.ReactNode }) {
  const slot = useContext(MenuSlot);
  return slot ? createPortal(children, slot) : null;
}

/** หน้าลึกบอกแถบบนมือถือว่าชื่ออะไรและกลับไปไหน */
export function useDeepPage(title: string | undefined, back: string | undefined) {
  const setBar = useContext(SetPageBar);
  useEffect(() => {
    if (!back) return;
    setBar({ title, back });
    return () => setBar(null);
  }, [setBar, title, back]);
}
