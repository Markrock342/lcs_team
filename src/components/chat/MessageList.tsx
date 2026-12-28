"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { ArrowDown, ClipboardList, FileText } from "lucide-react";
import { Button } from "@/components/ui";
import { useWide } from "@/hooks/useWide";
import { dayLabel, isFollowUp } from "@/lib/chat/messages";
import type { Outgoing } from "@/lib/chat/outbox";
import type { Message, Profile } from "@/lib/types";
import { MessageItem, MessageText, type MessageActions } from "./MessageItem";
import { outbox } from "./use-chat";

function OutgoingItem({ item }: { item: Outgoing }) {
  const failed = item.status === "failed";
  return (
    <div className="flex flex-col items-end px-1 pt-1.5">
      <div className={`max-w-[min(90%,44rem)] rounded-2xl px-3.5 py-2 wrap-anywhere ${failed ? "bg-(--status-red-bg)" : "bg-accent-soft opacity-70"}`}>
        {item.content && <p className="whitespace-pre-wrap text-base"><MessageText content={item.content} /></p>}
        {(item.file || item.gif) && <p className="flex items-center gap-2 text-sm"><FileText size={15} aria-hidden /> {item.file?.name ?? item.gif?.name}</p>}
        {item.task && <p className="flex items-center gap-2 text-sm"><ClipboardList size={15} aria-hidden /> {item.task.title}</p>}
      </div>
      <div className="flex min-h-9 flex-wrap items-center justify-end gap-x-1 text-xs text-muted" role={failed ? "alert" : "status"}>
        {failed ? <span className="text-(--status-red-fg)">ส่งไม่สำเร็จ {item.error}</span> : item.status === "uploading" ? "กำลังอัปโหลดไฟล์" : item.status === "queued" ? "รอส่ง" : "กำลังส่ง"}
        {failed && <button type="button" onClick={() => void outbox.retry(item.id)} className="min-h-11 rounded-lg px-2 text-sm font-semibold lg:min-h-9 text-accent hover:bg-card-hover">ลองส่งอีกครั้ง</button>}
        {item.status !== "sending" && <button type="button" onClick={() => outbox.discard(item.id)} className="min-h-11 rounded-lg px-2 text-sm font-medium lg:min-h-9 hover:bg-card-hover">{failed ? "ทิ้งข้อความ" : "ยกเลิก"}</button>}
      </div>
    </div>
  );
}

type Props = {
  messages: Message[];
  outgoing: Outgoing[];
  me: Profile;
  profiles: Profile[];
  actions: MessageActions;
  /** ข้อความที่ต้องเลื่อนไปหา วัตถุใหม่ = สั่งใหม่ แม้เป็นข้อความเดิม */
  jump: { id: string } | null;
  /** อยู่ท้ายรายการหรือไม่ หน้าแม่สั่งให้เลื่อนลงหรือหยุดตามได้ */
  stickRef: RefObject<boolean>;
  older?: { hasMore: boolean; loading: boolean; load: () => Promise<void> };
  empty?: React.ReactNode;
};

export function MessageList({ messages, outgoing, me, profiles, actions, jump, stickRef, older, empty }: Props) {
  const touch = useWide("(hover: none)");
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const fromBottom = useRef<number | null>(null);
  const jumped = useRef<Props["jump"]>(null);
  const firstShown = useRef<string | undefined>(undefined);
  const lastId = messages.at(-1)?.id;
  const [seenId, setSeenId] = useState(lastId);
  const [atBottom, setAtBottom] = useState(true);
  const lastOwn = messages.findLast((message) => message.sender_id === me.id && !message.deleted_at)?.id;
  const sendingCount = outgoing.length;

  function toBottom() {
    const node = box.current;
    if (!node) return;
    stickRef.current = true;
    node.scrollTop = node.scrollHeight;
  }

  useLayoutEffect(() => {
    const node = box.current;
    if (!node) return;
    const grew = firstShown.current !== messages[0]?.id;
    firstShown.current = messages[0]?.id;
    if (grew && fromBottom.current !== null) {
      // เติมข้อความเก่าด้านบนแล้ว ให้สายตาอยู่ที่เดิม
      node.scrollTop = node.scrollHeight - fromBottom.current;
      fromBottom.current = null;
    } else if (jump && jumped.current !== jump && messages.some((message) => message.id === jump.id)) {
      jumped.current = jump;
      stickRef.current = false;
      node.querySelector(`[data-message="${jump.id}"]`)?.scrollIntoView({ block: "center" });
    } else if (stickRef.current) node.scrollTop = node.scrollHeight;
  }, [messages, sendingCount, stickRef, jump]);

  // รูปโหลดเสร็จหรือแป้นพิมพ์เด้งขึ้นทำให้ความสูงเปลี่ยน ถ้าอยู่ท้ายรายการให้อยู่ท้ายต่อไป
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      if (stickRef.current && box.current) box.current.scrollTop = box.current.scrollHeight;
    });
    if (box.current) observer.observe(box.current);
    if (content.current) observer.observe(content.current);
    return () => observer.disconnect();
  }, [stickRef]);

  async function loadOlder() {
    const node = box.current;
    if (!node || !older) return;
    stickRef.current = false;
    fromBottom.current = node.scrollHeight - node.scrollTop;
    await older.load().catch(() => { fromBottom.current = null; });
  }

  const fresh = !atBottom && lastId !== seenId;
  if (atBottom && lastId !== seenId) setSeenId(lastId);

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={box}
        tabIndex={0}
        role="log"
        aria-label="ข้อความ"
        onScroll={(event) => {
          const node = event.currentTarget;
          const bottom = node.scrollHeight - node.scrollTop - node.clientHeight < 80;
          stickRef.current = bottom;
          setAtBottom(bottom);
        }}
        className="h-full overflow-y-auto overscroll-contain px-2 pb-3 sm:px-4"
      >
        <div ref={content} className={`mx-auto w-full max-w-204 ${messages.length || sendingCount ? "" : "h-full"}`}>
          {older?.hasMore && <div className="flex justify-center py-3"><Button variant="secondary" loading={older.loading} onClick={() => void loadOlder()}>ดูข้อความก่อนหน้า</Button></div>}
          {messages.map((message, index) => {
            const previous = messages[index - 1];
            const day = dayLabel(message.created_at);
            const newDay = !previous || dayLabel(previous.created_at) !== day;
            return (
              <div key={message.id}>
                {newDay && <p className="my-3 flex items-center gap-3 text-xs font-medium text-muted before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">{day}</p>}
                <MessageItem message={message} me={me} profiles={profiles} followUp={isFollowUp(previous, message)} highlighted={jump?.id === message.id} showReads={message.id === lastOwn} touch={touch} actions={actions} />
              </div>
            );
          })}
          {outgoing.map((item) => <OutgoingItem key={item.id} item={item} />)}
          {!messages.length && !sendingCount && empty}
        </div>
      </div>
      {fresh && <button type="button" onClick={() => { toBottom(); setAtBottom(true); }} className="absolute bottom-3 left-1/2 flex min-h-11 -translate-x-1/2 items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-semibold text-on-accent shadow-(--shadow-float)"><ArrowDown size={15} aria-hidden /> ข้อความใหม่</button>}
    </div>
  );
}
