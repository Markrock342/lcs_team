"use client";

import { useEffect, useRef, useState } from "react";
import { Copy, Download, MessageSquare, MoreHorizontal, Pencil, Pin, Reply, SmilePlus, SquareCheckBig, Trash2 } from "lucide-react";
import { ChatEmojiPicker } from "@/components/ChatEmojiPicker";
import { Modal } from "@/components/ui";
import { downloadChatFile } from "@/lib/chat";
import { QUICK_EMOJIS } from "@/lib/chat-emoji";
import { isChatGif } from "@/lib/chat-gif";
import { isImageFile } from "@/lib/upload";
import type { Message } from "@/lib/types";
import type { MessageActions } from "./MessageItem";

const ICON = "flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-card-hover hover:text-foreground";
const ITEM = "flex min-h-12 w-full items-center gap-3 px-4 text-left hover:bg-card-hover lg:min-h-10 lg:gap-2.5 lg:px-3.5 lg:text-sm";

/** ความกว้างของเมนู (w-56) */
const MENU = 224;

export type OpenTool = "menu-up" | "menu-down" | "emoji" | null;

/** คำสั่งของข้อความ: เมาส์ชี้แล้วเห็นเป็นเมนูเล็ก · จอสัมผัสเป็นแผ่นจากล่าง เปิดด้วยปุ่มจุดหรือกดค้าง */
export function MessageTools({ message, own, manage, touch, open, onOpen, onEdit, actions }: {
  message: Message;
  own: boolean;
  manage: boolean;
  touch: boolean;
  open: OpenTool;
  onOpen: (tool: OpenTool) => void;
  onEdit: () => void;
  actions: MessageActions;
}) {
  const tools = useRef<HTMLDivElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const [side, setSide] = useState<"left" | "right">("left");
  const menu = open === "menu-up" || open === "menu-down";
  const close = useRef(onOpen);
  useEffect(() => { close.current = onOpen; });

  useEffect(() => {
    if (!menu || touch) return;
    const outside = (event: PointerEvent) => { if (!tools.current?.contains(event.target as Node)) close.current(null); };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      close.current(null);
      more.current?.focus();
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [menu, touch]);

  // ข้อความของตัวเองกางไปทางซ้าย ของคนอื่นไปทางขวา ด้านไหนที่ไม่พอให้สลับ
  function toggle(tool: OpenTool) {
    const box = tools.current!.getBoundingClientRect();
    const area = tools.current!.closest("[role=log]")?.getBoundingClientRect() ?? { left: 0, right: window.innerWidth };
    const fits = { right: box.right - MENU >= area.left, left: box.left + MENU <= area.right };
    setSide(own ? (fits.right ? "right" : "left") : fits.left ? "left" : "right");
    onOpen(tool);
  }
  const run = (action: () => void) => () => { onOpen(null); action(); };
  const image = Boolean(message.file_url) && (isImageFile(message.file_type) || isChatGif(message.file_type, message.file_name));
  const items = (
    <>
      {touch && (
        <div className="grid grid-cols-5 px-2 pb-1">
          {QUICK_EMOJIS.slice(0, 4).map((emoji) => <button key={emoji} type="button" aria-label={`อิโมจิ ${emoji}`} onClick={run(() => actions.react(message, emoji))} className="flex min-h-12 items-center justify-center rounded-lg text-2xl active:bg-card-hover">{emoji}</button>)}
          <button type="button" aria-label="อิโมจิอื่น" onClick={() => onOpen("emoji")} className="flex min-h-12 items-center justify-center rounded-lg text-muted active:bg-card-hover"><SmilePlus size={22} /></button>
        </div>
      )}
      {touch && <button type="button" className={ITEM} onClick={run(() => actions.reply(message))}><Reply size={18} aria-hidden /> ตอบกลับ</button>}
      {actions.toTask && !message.linked_task && <button type="button" className={`${ITEM} font-medium text-accent`} onClick={run(() => actions.toTask!(message))}><SquareCheckBig size={18} aria-hidden /> สร้างงานจากข้อความ</button>}
      {actions.thread && <button type="button" className={ITEM} onClick={run(() => actions.thread!(message))}><MessageSquare size={18} aria-hidden /> ตอบในเธรด</button>}
      {message.content && <button type="button" className={ITEM} onClick={run(() => actions.copy(message))}><Copy size={18} aria-hidden /> คัดลอกข้อความ</button>}
      {image && <button type="button" className={ITEM} onClick={run(() => void downloadChatFile(message.file_url!, message.file_name ?? "image.png").catch(() => window.open(message.file_url!, "_blank", "noopener")))}><Download size={18} aria-hidden /> ดาวน์โหลดรูป</button>}
      {manage && <button type="button" className={ITEM} onClick={run(() => actions.pin(message))}><Pin size={18} aria-hidden /> {message.pinned_at ? "เลิกปักหมุด" : "ปักหมุด"}</button>}
      {own && message.content && <button type="button" className={ITEM} onClick={run(onEdit)}><Pencil size={18} aria-hidden /> แก้ข้อความ</button>}
      {manage && <button type="button" className={`${ITEM} text-(--status-red-fg)`} onClick={run(() => actions.remove(message))}><Trash2 size={18} aria-hidden /> ลบข้อความ</button>}
    </>
  );
  const emoji = <ChatEmojiPicker open={open === "emoji"} onClose={() => onOpen(null)} onPick={(value) => { actions.react(message, value); onOpen(null); }} compact align={side} />;

  if (touch) {
    return (
      <div className="relative shrink-0">
        <button type="button" onClick={() => onOpen("menu-down")} aria-label="ตัวเลือกข้อความ" aria-haspopup="dialog" className="flex size-11 items-center justify-center rounded-lg text-muted active:bg-card-hover"><MoreHorizontal size={18} /></button>
        {emoji}
        <Modal open={menu} onClose={() => onOpen(null)} title="ตัวเลือกข้อความ"><div className="-mx-5 -my-2">{items}</div></Modal>
      </div>
    );
  }
  return (
    <div ref={tools} className={`relative flex shrink-0 transition-opacity [@media(hover:hover)]:opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 ${open ? "opacity-100!" : ""}`}>
      <button type="button" className={ICON} aria-label="ใส่อิโมจิ" aria-expanded={open === "emoji"} onMouseDown={(event) => event.stopPropagation()} onClick={() => toggle(open === "emoji" ? null : "emoji")}><SmilePlus size={16} /></button>
      {emoji}
      <button type="button" className={ICON} aria-label="ตอบกลับ" onClick={() => actions.reply(message)}><Reply size={16} /></button>
      <button
        ref={more}
        type="button"
        className={ICON}
        aria-label="ตัวเลือกข้อความ"
        aria-expanded={menu}
        onClick={(event) => toggle(menu ? null : event.currentTarget.getBoundingClientRect().top > window.innerHeight / 2 ? "menu-up" : "menu-down")}
      >
        <MoreHorizontal size={17} />
      </button>
      {menu && <div role="group" aria-label="ตัวเลือกข้อความ" className={`menu-pop absolute z-20 w-56 overflow-clip rounded-2xl border border-border bg-card py-1 shadow-(--shadow-float) ${open === "menu-up" ? "bottom-full mb-1" : "top-full mt-1"} ${side === "right" ? "right-0" : "left-0"}`}>{items}</div>}
    </div>
  );
}
