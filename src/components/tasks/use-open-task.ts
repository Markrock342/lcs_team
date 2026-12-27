"use client";

import { useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/** งานที่เปิดอยู่เก็บใน ?open= จึงแชร์ลิงก์ได้ และปุ่มย้อนกลับปิดแผงได้ */
export function useOpenTask() {
  const pathname = usePathname();
  const params = useSearchParams();
  const pushed = useRef(false);

  function urlWith(id: string | null) {
    const next = new URLSearchParams(params);
    next.delete("open");
    next.delete("create");
    if (id) next.set("open", id);
    return next.size ? `${pathname}?${next}` : pathname;
  }

  return {
    openId: params.get("open"),
    open(id: string) {
      if (params.get("open")) window.history.replaceState(null, "", urlWith(id));
      else {
        pushed.current = true;
        window.history.pushState(null, "", urlWith(id));
      }
    },
    close() {
      if (pushed.current) {
        pushed.current = false;
        window.history.back();
      } else window.history.replaceState(null, "", urlWith(null));
    },
  };
}
