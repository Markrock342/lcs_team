"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ClipboardList, CornerDownRight, FileText, ImagePlay, Paperclip, Plus, Send, SmilePlus, X } from "lucide-react";
import { ChatEmojiPicker } from "@/components/ChatEmojiPicker";
import { ChatGifPicker } from "@/components/ChatGifPicker";
import { ChatMentionInput, type ChatMentionInputHandle } from "@/components/ChatMentionInput";
import { useSlashShortcut } from "@/hooks/useSlashShortcut";
import { parseMentions } from "@/lib/activity";
import { chatAttachmentError } from "@/lib/chat-attachments";
import { isChatGif, type ChatGif } from "@/lib/chat-gif";
import { runSlashCommand } from "@/lib/chat-slash";
import { draftKey, keepDraft, readDraft, type Draft } from "@/lib/chat/drafts";
import { isImageFile } from "@/lib/upload";
import type { Message, Profile } from "@/lib/types";
import { TaskPicker } from "./TaskPicker";
import { outbox } from "./use-chat";

const TOOL = "flex size-11 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-card-hover hover:text-foreground";
const ITEM = "flex min-h-11 w-full items-center gap-2.5 px-3.5 text-left text-sm hover:bg-card-hover";

function Chip({ icon, children, label, onRemove }: { icon: React.ReactNode; children: React.ReactNode; label: string; onRemove: () => void }) {
  return (
    <div className="mb-2 flex min-h-11 items-center gap-2 rounded-lg bg-surface-soft pl-3 text-sm">
      <span className="shrink-0 text-accent">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <button type="button" onClick={onRemove} aria-label={label} className={TOOL}><X size={16} /></button>
    </div>
  );
}

const EMPTY: Draft = { text: "", file: null, gif: null, task: null };

type Props = {
  roomId: string;
  threadId: string | null;
  placeholder: string;
  me: Profile;
  profiles: Profile[];
  gifs: ChatGif[];
  replyTo: Message | null;
  onClearReply: () => void;
  onSent: () => void;
  onTyping: () => void;
  onStopTyping: () => void;
  /** ไฟล์ที่ลากมาวางในห้อง */
  dropped?: { files: File[] } | null;
  /** กด / ที่ไหนก็ได้ในหน้าแล้วเริ่มพิมพ์คำสั่ง */
  shortcut: boolean;
};

/** ช่องพิมพ์ของหนึ่งห้องหรือหนึ่งเธรด ต้องใส่ key ตามห้องเสมอเพื่อไม่ให้ร่างข้ามห้อง */
export function Composer({ roomId, threadId, placeholder, me, profiles, gifs, replyTo, onClearReply, onSent, onTyping, onStopTyping, dropped, shortcut }: Props) {
  const key = draftKey(me.id, roomId, threadId);
  const [draft, setDraft] = useState<Draft>(() => readDraft(key));
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const [emoji, setEmoji] = useState(false);
  const [dialog, setDialog] = useState<"gif" | "task" | null>(null);
  const [seenDrop, setSeenDrop] = useState(dropped);
  const input = useRef<ChatMentionInputHandle>(null);
  const picker = useRef<HTMLInputElement>(null);
  const tools = useRef<HTMLDivElement>(null);
  const hintId = `composer-hint-${threadId ?? roomId}`;
  useSlashShortcut(input, shortcut && !dialog);

  function change(changes: Partial<Draft>) {
    setDraft((current) => ({ ...current, ...changes }));
  }
  useEffect(() => { keepDraft(key, draft); }, [key, draft]);
  useEffect(() => { if (replyTo) input.current?.focus(); }, [replyTo]);

  const preview = useMemo(() => (draft.file && isImageFile(draft.file.type) ? URL.createObjectURL(draft.file) : null), [draft.file]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  useEffect(() => {
    if (!menu) return;
    const outside = (event: PointerEvent) => { if (!tools.current?.contains(event.target as Node)) setMenu(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setMenu(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [menu]);

  function attach(files: File[]) {
    const problem = chatAttachmentError(files);
    if (problem) return setError(problem);
    const file = files[0];
    if (!file) return;
    setError("");
    change({ gif: null, file: isChatGif(file.type, file.name) && file.type !== "image/gif" ? new File([file], file.name, { type: "image/gif", lastModified: file.lastModified }) : file });
  }
  if (dropped !== seenDrop) {
    setSeenDrop(dropped);
    if (dropped) attach(dropped.files);
  }

  function paste(event: React.ClipboardEvent) {
    const file = Array.from(event.clipboardData.items).find((item) => item.kind === "file")?.getAsFile();
    if (!file) return;
    event.preventDefault();
    const type = file.type || "application/octet-stream";
    attach([file.name.includes(".") ? file : new File([file], `pasted-${Date.now()}.${type.startsWith("image/") ? type.slice(6).replace("jpeg", "jpg") : "bin"}`, { type })]);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    let content = draft.text.trim() || null;
    let task = draft.task;
    if (!content && !draft.file && !draft.gif) {
      if (task) setError("พิมพ์ข้อความประกอบงานก่อนส่ง");
      return;
    }
    if (content && content.length > 10_000) return setError("ข้อความยาวเกิน 10,000 ตัวอักษร แบ่งส่งเป็นหลายข้อความ");
    setError("");
    setNotice("");
    if (content?.startsWith("/")) {
      setBusy(true);
      // เอาออกจากร่างก่อนรัน ถ้าสลับห้องระหว่างรอแล้วกลับมา คำสั่งเดิมจะไม่ถูกส่งซ้ำ
      keepDraft(key, EMPTY);
      const result = await runSlashCommand(content, me.id);
      setBusy(false);
      if (result?.kind === "error") {
        keepDraft(key, draft);
        return setError(result.text);
      }
      if (result?.kind === "help") {
        change({ text: "" });
        return setNotice(result.text);
      }
      if (result) {
        content = result.linkedTaskId ? result.content : `${result.content}\n${result.href}`;
        if (result.linkedTaskId) task = { id: result.linkedTaskId, title: result.content };
      }
    }
    void outbox.send({ userId: me.id, roomId, threadId, content, file: draft.file, gif: draft.gif, task, replyTo: replyTo?.deleted_at ? null : replyTo, mentionIds: parseMentions(content ?? "", profiles) });
    setDraft(EMPTY);
    onClearReply();
    onStopTyping();
    onSent();
    input.current?.focus();
  }

  return (
    <form onSubmit={submit} onPaste={paste} className="shrink-0 border-t border-border bg-card p-2.5 sm:p-3">
      <div className="mx-auto max-w-204">
      {error && <p role="alert" className="mb-2 rounded-lg bg-(--status-red-bg) px-3.5 py-2.5 text-sm text-(--status-red-fg)">{error}</p>}
      {notice && <Chip icon={<FileText size={15} aria-hidden />} label="ปิดคำแนะนำ" onRemove={() => setNotice("")}><span className="block whitespace-pre-wrap py-2">{notice}</span></Chip>}
      {replyTo && <Chip icon={<CornerDownRight size={15} aria-hidden />} label="ยกเลิกการตอบกลับ" onRemove={onClearReply}><span className="font-medium text-accent">ตอบ {replyTo.sender?.display_name}</span> · {replyTo.content || replyTo.file_name || "ไฟล์แนบ"}</Chip>}
      {draft.task && <Chip icon={<ClipboardList size={15} aria-hidden />} label="เอางานออก" onRemove={() => change({ task: null })}>{draft.task.title}</Chip>}
      {(draft.file || draft.gif) && (
        <Chip
          // eslint-disable-next-line @next/next/no-img-element
          icon={preview || draft.gif ? <img src={draft.gif?.previewUrl ?? draft.gif?.url ?? preview!} alt="" className="size-9 rounded-lg object-cover" /> : <FileText size={16} aria-hidden />}
          label="เอาไฟล์แนบออก"
          onRemove={() => change({ file: null, gif: null })}
        >
          {draft.file?.name ?? draft.gif?.name}
        </Chip>
      )}
      <div className="flex items-end gap-1 rounded-2xl border border-control bg-card p-1 focus-box">
        <div ref={tools} className="relative">
          <button type="button" onClick={() => setMenu(!menu)} aria-label="แนบไฟล์ GIF หรืองาน" aria-expanded={menu} className={TOOL}><Plus size={20} className={`transition-transform ${menu ? "rotate-45" : ""}`} /></button>
          {menu && (
            <div className="absolute bottom-full left-0 z-20 mb-2 w-44 overflow-hidden rounded-2xl border border-border bg-card py-1 shadow-(--shadow-float)">
              <button type="button" className={ITEM} onClick={() => { setMenu(false); picker.current?.click(); }}><Paperclip size={16} aria-hidden /> แนบไฟล์</button>
              <button type="button" className={ITEM} onClick={() => { setMenu(false); setDialog("gif"); }}><ImagePlay size={16} aria-hidden /> เลือก GIF</button>
              <button type="button" className={ITEM} onClick={() => { setMenu(false); setDialog("task"); }}><ClipboardList size={16} aria-hidden /> แนบงาน</button>
            </div>
          )}
          <input ref={picker} type="file" className="hidden" onChange={(event) => { attach(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
        </div>
        <ChatMentionInput
          ref={input}
          value={draft.text}
          onChange={(text) => { change({ text }); if (text.trim()) onTyping(); }}
          profiles={profiles}
          currentUserId={me.id}
          describedBy={hintId}
          disabled={busy}
          placeholder={placeholder}
        />
        <div className="relative max-sm:hidden">
          <button type="button" onMouseDown={(event) => event.stopPropagation()} onClick={() => setEmoji(!emoji)} aria-label="แทรกอิโมจิ" aria-expanded={emoji} className={TOOL}><SmilePlus size={18} /></button>
          <ChatEmojiPicker open={emoji} onClose={() => setEmoji(false)} align="right" onPick={(value) => { input.current?.insertAtCursor(value); setEmoji(false); }} />
        </div>
        <button type="submit" onMouseDown={(event) => event.preventDefault()} disabled={busy || (!draft.text.trim() && !draft.file && !draft.gif)} aria-label="ส่งข้อความ" className="flex size-11 shrink-0 items-center justify-center rounded-lg bg-accent text-on-accent transition-colors hover:bg-accent-dim disabled:bg-surface-soft disabled:text-muted"><Send size={18} /></button>
      </div>
      <p id={hintId} className="mt-1.5 px-1 text-xs text-muted max-sm:sr-only">Enter ส่ง · Shift + Enter ขึ้นบรรทัดใหม่ · พิมพ์ / ดูคำสั่ง</p>
      </div>

      {dialog === "gif" && <ChatGifPicker gifs={gifs} onPick={(file) => attach([file])} onPickRemote={(gif) => change({ gif, file: null })} onClose={() => setDialog(null)} />}
      {dialog === "task" && <TaskPicker onPick={(task) => { change({ task }); setDialog(null); }} onClose={() => setDialog(null)} />}
    </form>
  );
}
