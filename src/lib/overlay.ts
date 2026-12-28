import { useEffect, useLayoutEffect, useRef, type RefObject } from "react";

type CloseWatcherLike = { onclose: (() => void) | null; destroy: () => void };

/** ปุ่มกลับของ Android ปิดชั้นบนสุดแทนการออกจากหน้า · เบราว์เซอร์ที่ไม่รองรับใช้ปุ่มปิดตามเดิม */
export function useBackToClose(open: boolean, requestClose: () => void) {
  const closeRef = useRef(requestClose);
  useEffect(() => { closeRef.current = requestClose; }, [requestClose]);
  useEffect(() => {
    const Watcher = (window as unknown as { CloseWatcher?: new () => CloseWatcherLike }).CloseWatcher;
    if (!open || !Watcher) return;
    let watcher: CloseWatcherLike | null = null;
    let stopped = false;
    const watch = () => {
      if (stopped) return;
      watcher = new Watcher();
      watcher.onclose = () => {
        closeRef.current();
        // ถ้าถามก่อนทิ้งแล้วเลือกกรอกต่อ ชั้นนี้ยังเปิดอยู่ จึงต้องเฝ้าปุ่มกลับต่อ
        window.setTimeout(watch);
      };
    };
    watch();
    return () => { stopped = true; watcher?.destroy(); };
  }, [open]);
}

/** ตอนปิด ให้ภาพสำเนาเลื่อนออกแทนของจริงที่ถูกถอดไปแล้ว */
export function useExitMotion(open: boolean, layerRef: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!open || !layer) return;
    return () => {
      if (!layer.isConnected || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const ghost = layer.cloneNode(true) as HTMLElement;
      const fields = layer.querySelectorAll<HTMLInputElement>("input, textarea, select");
      ghost.querySelectorAll<HTMLInputElement>("input, textarea, select").forEach((field, index) => {
        if (field.type !== "file") field.value = fields[index].value;
        field.removeAttribute("name");
      });
      for (const node of [ghost, ...ghost.querySelectorAll("[id], [role], [aria-modal]")]) {
        node.removeAttribute("id");
        node.removeAttribute("role");
        node.removeAttribute("aria-modal");
        node.removeAttribute("aria-label");
      }
      ghost.inert = true;
      ghost.setAttribute("aria-hidden", "true");
      ghost.classList.add("layer-out");
      document.body.append(ghost);
      const from = layer.querySelectorAll<HTMLElement>("[data-scroll]");
      ghost.querySelectorAll<HTMLElement>("[data-scroll]").forEach((node, index) => { node.scrollTop = from[index].scrollTop; });
      window.setTimeout(() => ghost.remove(), 160);
    };
  }, [open, layerRef]);
}

const DRAG_CLOSE = 96;

/** ลากหัวแผงลงเพื่อปิด ใช้กับนิ้วเท่านั้น ปุ่มปิดยังอยู่เสมอ */
export function useDragToClose(sheetRef: RefObject<HTMLElement | null>, requestClose: () => void) {
  const startRef = useRef<{ y: number; at: number } | null>(null);
  const move = (value: string, smooth: boolean) => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    sheet.style.transition = smooth ? "transform var(--duration-base) var(--ease-out)" : "none";
    sheet.style.transform = value;
  };
  return {
    onPointerDown(event: React.PointerEvent) {
      if (event.pointerType !== "touch" || !matchMedia("(max-width: 39.99rem)").matches) return;
      if ((event.target as HTMLElement).closest("button, a, input")) return;
      startRef.current = { y: event.clientY, at: event.timeStamp };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: React.PointerEvent) {
      if (startRef.current) move(`translateY(${Math.max(0, event.clientY - startRef.current.y)}px)`, false);
    },
    onPointerUp(event: React.PointerEvent) {
      const start = startRef.current;
      startRef.current = null;
      if (!start) return;
      const distance = event.clientY - start.y;
      const speed = distance / Math.max(1, event.timeStamp - start.at);
      move("", true);
      if (distance > DRAG_CLOSE || (distance > 32 && speed > 0.6)) requestClose();
    },
    onPointerCancel() {
      startRef.current = null;
      move("", true);
    },
  };
}
