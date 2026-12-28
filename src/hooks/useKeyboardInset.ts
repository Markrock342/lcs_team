"use client";

import { useEffect } from "react";

/** คีย์บอร์ดบนจอเปิดอยู่ไหม และบังท้ายจอเท่าไร · หายไปไม่ถึง 120 เป็นแถบที่อยู่ของเบราว์เซอร์ · ซูมหน้าอยู่ไม่ใช่คีย์บอร์ด */
export function keyboardHeight(windowHeight: number, view: { height: number; offsetTop: number; scale: number }) {
  // เบราว์เซอร์เลื่อนจอตามช่องพิมพ์ได้ จึงดูว่าเปิดจากความสูงที่หายไป ไม่ใช่ส่วนที่ยังบังอยู่
  const open = windowHeight - view.height > 120 && view.scale < 1.05;
  return { open, covered: open ? Math.max(0, Math.round(windowHeight - view.height - view.offsetTop)) : 0 };
}

/** บอก CSS ว่าคีย์บอร์ดบนจอสูงเท่าไร เพื่อให้แถบล่างหลบและช่องพิมพ์ไม่โดนบัง */
export function useKeyboardInset() {
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const root = document.documentElement;
    const update = () => {
      const { open, covered } = keyboardHeight(window.innerHeight, view);
      root.style.setProperty("--keyboard", `${covered}px`);
      root.toggleAttribute("data-keyboard", open);
    };
    view.addEventListener("resize", update);
    view.addEventListener("scroll", update);
    return () => {
      view.removeEventListener("resize", update);
      view.removeEventListener("scroll", update);
    };
  }, []);
}
