"use client";

import { useEffect, type RefObject } from "react";
import type { ChatMentionInputHandle } from "@/components/ChatMentionInput";

/** กด / ตอนที่ไม่ได้พิมพ์อยู่ที่อื่น แล้วเริ่มพิมพ์คำสั่งในช่องแชท */
export function useSlashShortcut(input: RefObject<ChatMentionInputHandle | null>, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    function start(event: KeyboardEvent) {
      if (event.defaultPrevented || event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.repeat) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, textarea, select, [contenteditable], [role=dialog], [role=menu]")) return;
      if (document.querySelector("dialog[open], [role=dialog], [role=menu]")) return;
      event.preventDefault();
      input.current?.insertAtCursor("/");
    }
    document.addEventListener("keydown", start);
    return () => document.removeEventListener("keydown", start);
  }, [enabled, input]);
}
