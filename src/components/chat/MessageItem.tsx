"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { ClipboardList, CornerDownRight, FileText, MessageSquare, Pin } from "lucide-react";
import { Avatar, Button } from "@/components/ui";
import { ChatImageViewer } from "@/components/ChatImageViewer";
import { getReadReceiptNames } from "@/lib/chat";
import { isChatGif } from "@/lib/chat-gif";
import { clock, splitText } from "@/lib/chat/messages";
import { isImageFile } from "@/lib/upload";
import type { Message, Profile } from "@/lib/types";
import { useSwipeRight } from "@/components/tasks/use-swipe";
import { MessageTools, type OpenTool } from "./MessageTools";
import { useHold } from "./use-hold";

export type MessageActions = {
  reply: (message: Message) => void;
  react: (message: Message, emoji: string) => void;
  edit: (message: Message, content: string) => Promise<boolean>;
  pin: (message: Message) => void;
  remove: (message: Message) => void;
  copy: (message: Message) => void;
  thread?: (message: Message) => void;
  toTask?: (message: Message) => void;
};

export function MessageText({ content }: { content: string }) {
  return splitText(content).map((part, index) => {
    if (part.kind === "mention") return <span key={index} className="font-medium text-accent">{part.text}</span>;
    if (part.kind === "page") return <Link key={index} href={part.text} className="text-accent underline underline-offset-2">{part.text}</Link>;
    if (part.kind === "link") return <a key={index} href={part.text} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-2">{part.text}</a>;
    return part.text;
  });
}

function Attachment({ message }: { message: Message }) {
  const [open, setOpen] = useState(false);
  const [broken, setBroken] = useState(false);
  const gif = isChatGif(message.file_type, message.file_name);
  const name = message.file_name ?? "ไฟล์แนบ";
  if (!message.file_url) return null;
  if (!gif && !isImageFile(message.file_type)) {
    return <a href={message.file_url} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 lg:min-h-9 max-w-full items-center gap-2 text-sm font-medium text-accent hover:underline"><FileText size={16} aria-hidden className="shrink-0" /> {name}</a>;
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label={`ดูรูป ${name}`} aria-haspopup="dialog" className="mt-1 block max-w-sm overflow-hidden rounded-2xl border border-border bg-background">
        {broken
          ? <span className="block p-4 text-sm text-muted">{name}</span>
          : <Image src={message.file_url} alt={name} width={400} height={300} unoptimized={gif} onError={() => setBroken(true)} className="max-h-72 w-full object-contain" />}
      </button>
      {open && <ChatImageViewer src={message.file_url} name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

function EditBox({ message, onSave, onClose }: { message: Message; onSave: MessageActions["edit"]; onClose: () => void }) {
  const [text, setText] = useState(message.content ?? "");
  const [saving, setSaving] = useState(false);

  async function save() {
    if (saving || !text.trim()) return;
    if (text.trim() === message.content) return onClose();
    setSaving(true);
    if (await onSave(message, text.trim())) onClose();
    else setSaving(false);
  }

  return (
    <div className="w-[min(28rem,70vw)] space-y-2">
      <textarea
        autoFocus
        aria-label="แก้ข้อความ"
        value={text}
        rows={Math.min(8, text.split("\n").length + 1)}
        maxLength={10_000}
        readOnly={saving}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === "Escape") onClose();
          if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); void save(); }
        }}
        className="w-full resize-none rounded-lg border border-control bg-background px-3 py-2 text-base"
      />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" disabled={saving} onClick={onClose}>ยกเลิก</Button>
        <Button loading={saving} disabled={!text.trim()} onClick={() => void save()}>บันทึก</Button>
      </div>
    </div>
  );
}

type Props = {
  message: Message;
  me: Profile;
  profiles: Profile[];
  followUp: boolean;
  highlighted: boolean;
  showReads: boolean;
  /** จอที่ไม่มีเมาส์: คำสั่งอยู่ในแผ่นจากล่าง */
  touch: boolean;
  actions: MessageActions;
};

export function MessageItem({ message, me, profiles, followUp, highlighted, showReads, touch, actions }: Props) {
  const own = message.sender_id === me.id;
  const manage = own || me.role === "admin";
  const deleted = Boolean(message.deleted_at);
  const name = message.sender?.display_name ?? "ไม่มีชื่อ";
  const reply = message.reply_to_id ? message.reply_to : null;
  const reads = own && showReads && !deleted ? getReadReceiptNames(message.reads, message.sender_id, profiles) : [];
  const reactions = message.reactions ?? [];
  const emojis = [...new Set(reactions.map((reaction) => reaction.emoji))];
  const [editing, setEditing] = useState(false);
  const [tool, setTool] = useState<OpenTool>(null);
  const row = useRef<HTMLElement>(null);
  const live = touch && !deleted && !editing;
  const swipe = useSwipeRight(row, live ? () => actions.reply(message) : undefined);
  const hold = useHold(live ? () => setTool("menu-down") : undefined);
  // รูปใหญ่ แผ่นคำสั่ง และช่องอิโมจิอยู่ในแถวนี้ด้วย แตะในนั้นต้องไม่นับเป็นท่าของข้อความ
  const inLayer = (target: EventTarget) => {
    const layer = (target as Element).closest("dialog, [role=dialog], [role=listbox]");
    return Boolean(layer && row.current?.contains(layer));
  };
  const gestures = live && hold ? {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => { if (inLayer(event.target)) return; swipe.onPointerDown?.(event); hold.onPointerDown(event); },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => { swipe.onPointerMove?.(event); hold.onPointerMove(event); },
    onPointerUp: () => { swipe.onPointerUp?.(); hold.onPointerUp(); },
    onPointerCancel: () => { swipe.onPointerCancel?.(); hold.onPointerCancel(); },
    onTouchEnd: hold.onTouchEnd,
  } : {};

  return (
    <article ref={row} {...gestures} data-message={message.id} aria-label={`${name} ${clock(message.created_at)}`} className={`group flex gap-2 rounded-lg px-1 ${live ? "touch-pan-y select-none [-webkit-touch-callout:none]" : ""} ${followUp ? "pt-0.5" : "pt-3"} ${own ? "justify-end" : ""} ${highlighted ? "bg-accent-soft" : ""}`}>
      {!own && <div className="w-7 shrink-0">{!followUp && <Avatar name={name} src={message.sender?.avatar_url} size="sm" />}</div>}
      <div className={`flex min-w-0 max-w-[min(90%,44rem)] flex-col ${own ? "items-end" : "items-start"}`}>
        {!followUp && (
          <p className="mb-1 flex max-w-full items-baseline gap-2 px-1 text-xs text-muted">
            {!own && <span className="truncate text-sm font-semibold text-foreground">{name}</span>}
            {message.sender?.account_type === "BOT" && <span className="shrink-0 rounded-lg bg-accent-soft px-1.5 font-semibold text-accent">ผู้ช่วย</span>}
            <time dateTime={message.created_at} className="shrink-0">{clock(message.created_at)}</time>
          </p>
        )}
        <div className={`flex max-w-full items-center gap-0.5 ${own ? "flex-row-reverse" : ""}`}>
          <div title={clock(message.created_at)} className={`min-w-0 rounded-2xl px-3.5 py-2 wrap-anywhere ${own ? "bg-accent-soft" : "bg-surface-raised"} ${followUp ? "" : own ? "rounded-tr-lg" : "rounded-tl-lg"}`}>
            {reply && (
              <div className="mb-1.5 flex items-start gap-1.5 text-xs text-muted">
                <CornerDownRight size={12} aria-hidden className="mt-0.5 shrink-0" />
                <span className="min-w-0">
                  <span className="font-medium text-accent">{reply.sender?.display_name ?? "ไม่มีชื่อ"}</span>
                  <span className="line-clamp-2">{reply.deleted_at ? "ข้อความถูกลบ" : reply.content || reply.file_name || "ไฟล์แนบ"}</span>
                </span>
              </div>
            )}
            {deleted ? <p className="text-sm italic text-muted">ข้อความถูกลบ</p> : editing ? <EditBox message={message} onSave={actions.edit} onClose={() => setEditing(false)} /> : (
              <>
                {message.content && <p className="whitespace-pre-wrap text-base"><MessageText content={message.content} /></p>}
                <Attachment message={message} />
                {message.linked_task && (
                  <Link href={`/tasks?open=${message.linked_task.id}`} className="mt-1.5 flex min-h-11 lg:min-h-9 items-center gap-2 rounded-lg bg-card px-2.5 py-1 text-sm font-medium text-accent hover:underline">
                    <ClipboardList size={15} aria-hidden className="shrink-0" /> <span className="min-w-0">{message.linked_task.title}</span>
                  </Link>
                )}
              </>
            )}
          </div>

          {!deleted && !editing && <MessageTools message={message} own={own} manage={manage} touch={touch} open={tool} onOpen={setTool} onEdit={() => setEditing(true)} actions={actions} />}
        </div>

        {!deleted && emojis.length > 0 && (
          <div className="mt-1 flex flex-wrap gap-1">
            {emojis.map((emoji) => {
              const who = reactions.filter((reaction) => reaction.emoji === emoji);
              const mine = who.some((reaction) => reaction.user_id === me.id);
              return (
                <button key={emoji} type="button" aria-pressed={mine} aria-label={`${emoji} ${who.length} คน`} title={who.map((reaction) => reaction.user?.display_name).filter(Boolean).join(", ")} onClick={() => actions.react(message, emoji)} className={`flex min-h-11 lg:min-h-8 items-center gap-1 rounded-full border px-2.5 text-sm ${mine ? "border-accent/50 bg-accent-soft" : "border-border bg-background hover:bg-card-hover"}`}>
                  {emoji} <span className="text-xs tabular-nums">{who.length}</span>
                </button>
              );
            })}
          </div>
        )}
        {!deleted && (message.edited_at || message.pinned_at || reads.length > 0) && (
          <p className="mt-0.5 flex max-w-full flex-wrap gap-x-2 px-1 text-xs text-muted">
            {message.pinned_at && <span className="inline-flex items-center gap-1 text-accent"><Pin size={11} aria-hidden /> ปักหมุด</span>}
            {message.edited_at && <span>แก้ไขแล้ว</span>}
            {reads.length > 0 && <span>อ่านแล้ว {reads.join(", ")}</span>}
          </p>
        )}
        {actions.thread && (message.thread_count ?? 0) > 0 && (
          <button type="button" onClick={() => actions.thread!(message)} className="flex min-h-11 lg:min-h-9 items-center gap-1.5 px-1 text-sm font-medium text-accent hover:underline"><MessageSquare size={14} aria-hidden /> {message.thread_count} ข้อความในเธรด</button>
        )}
      </div>
    </article>
  );
}
