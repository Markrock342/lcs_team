"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Bell, BellOff, Hash, Pencil, Pin, Trash2 } from "lucide-react";
import { ChatDropZone } from "@/components/ChatDropZone";
import { ChatMuteDialog, useMuteExpiry } from "@/components/ChatMuteDialog";
import { PageMenu, useDeepPage } from "@/components/PageBar";
import { Avatar, ErrorState } from "@/components/ui";
import { RowMenu } from "@/components/mobile-ui";
import { ListSkeleton } from "@/components/Skeleton";
import { TaskCreate } from "@/components/tasks/TaskCreate";
import { useTasks } from "@/components/tasks/use-tasks";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { chatMessageHref } from "@/lib/channels";
import { recentChatGifs } from "@/lib/chat-gif";
import { chatMuteLabel, isChatMuted } from "@/lib/chat-mute";
import { taskFromMessage, toggleReaction } from "@/lib/chat/messages";
import { isPrivate, type Room } from "@/lib/chat/rooms";
import { neonRequest } from "@/lib/neon/client";
import type { Message, MessageReaction, Profile } from "@/lib/types";
import { Composer } from "./Composer";
import { MessageList } from "./MessageList";
import { RoomSide } from "./RoomSide";
import type { MessageActions } from "./MessageItem";
import { ThreadPane } from "./ThreadPane";
import { chatWrite, useMarkRead, useRoom, useTyping } from "./use-chat";

function TaskFromMessage({ message, place, onClose, onLinked }: { message: Message; place: string; onClose: () => void; onLinked: (task: { id: string; title: string }) => void }) {
  const api = useTasks();
  const [initial] = useState(() => taskFromMessage(message, place, `${window.location.origin}${chatMessageHref(message.channel_id, message.id)}`));
  return (
    <TaskCreate
      api={api}
      initial={initial}
      onClose={onClose}
      onCreated={(id) => onLinked({ id, title: initial.title })}
    />
  );
}

function typingText(names: string[]) {
  if (names.length > 2) return `${names.length} คนกำลังพิมพ์`;
  return `${names.join(" และ ")} กำลังพิมพ์`;
}

type Props = {
  room: Room;
  title: string;
  person: Profile | null;
  me: Profile;
  profiles: Profile[];
  /** คนที่ออนไลน์อยู่ */
  online: string[];
  onPerson: (id: string) => void;
  canCreateTask: boolean;
  jumpTo: string | null;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMuted: (preference: Pick<Room, "mute_forever" | "muted_until">) => void;
};

export function ChatRoom({ room, title, person, me, profiles, online, onPerson, canCreateTask, jumpTo, onBack, onEdit, onDelete, onMuted }: Props) {
  const { confirm, toast } = useActionFeedback();
  const { messages, hasMore, typing, pinned: roomPins, outgoing, error, loading, reload, loadOlder, loadingOlder, patch } = useRoom(room.id, me.id);
  const { typing: onTyping, stop: onStopTyping } = useTyping(room.id);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [thread, setThread] = useState<Message | null>(null);
  const [taskFrom, setTaskFrom] = useState<Message | null>(null);
  const [dropped, setDropped] = useState<{ files: File[]; thread: string | null } | null>(null);
  const [muting, setMuting] = useState(false);
  const stick = useRef(true);
  useMuteExpiry(room);
  useDeepPage(title, "/chat", "กลับไปรายชื่อห้อง", () => { if (thread) closeThread(); else onBack(); });
  const loaded = !loading && !error;
  useMarkRead(room.id, messages, me.id);

  const [jump, setJump] = useState<{ id: string } | null>(null);
  const [jumped, setJumped] = useState<string | null>(null);
  const [asked, setAsked] = useState<string | null>(null);
  const target = asked ?? (jumped === jumpTo ? null : jumpTo);

  // ลิงก์จากการแจ้งเตือน: หรือหมุด: อยู่ในห้องก็เลื่อนไปหา เพิ่งมาถึงก็โหลดก่อน ถ้าเก่ากว่าหรืออยู่ในเธรดให้เปิดเธรดนั้น
  useEffect(() => {
    if (!target || !loaded) return;
    let cancelled = false;
    void (async () => {
      let found = messages.find((message) => message.id === target);
      if (!found) {
        const { message } = await neonRequest<{ message: Message | null }>(`/api/neon/chat?mode=message&id=${encodeURIComponent(target)}`).catch(() => ({ message: null }));
        if (cancelled) return;
        if (!message || message.channel_id !== room.id) toast("ไม่พบข้อความนี้ อาจถูกลบไปแล้ว");
        else if (!message.thread_id && Date.parse(message.created_at) >= Date.parse(messages.at(-1)?.created_at ?? "1970-01-01")) {
          await reload(); // ได้ข้อความใหม่แล้ว effect รอบถัดไปจะเจอเอง
          if (cancelled) return;
          found = message;
        } else {
          const rootId = message.thread_id ?? message.id;
          setThread(messages.find((row) => row.id === rootId) ?? { ...message, id: rootId });
          found = message;
        }
      }
      setAsked(null);
      if (target === jumpTo) setJumped(jumpTo);
      if (found) setJump({ id: target });
    })();
    return () => { cancelled = true; };
  }, [target, jumpTo, loaded, messages, room.id, reload, toast]);

  function closeThread() {
    setThread(null);
    setReplyTo(null);
  }

  /** เปลี่ยนบนจอก่อน แล้วคืนค่าเดิมเมื่อ server ไม่รับ */
  async function change(message: Message, next: Partial<Message>, data: Record<string, unknown>) {
    patch(message, (row) => ({ ...row, ...next }));
    try {
      await chatWrite("PATCH", { target: "message", id: message.id, data });
      return true;
    } catch (cause) {
      const before = Object.fromEntries(Object.keys(next).map((field) => [field, message[field as keyof Message]]));
      patch(message, (row) => ({ ...row, ...before }));
      toast(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ ลองอีกครั้ง");
      return false;
    }
  }

  async function react(message: Message, emoji: string) {
    const existing = message.reactions?.find((reaction) => reaction.user_id === me.id && reaction.emoji === emoji);
    if (existing?.id.startsWith("temp-")) return; // กำลังบันทึกอยู่
    patch(message, (row) => toggleReaction(row, emoji, me));
    try {
      if (existing) await chatWrite("DELETE", { target: "reaction", id: existing.id });
      else {
        const { reaction } = await chatWrite<{ reaction: MessageReaction }>("POST", { action: "reaction", data: { message_id: message.id, emoji } });
        patch(message, (row) => ({ ...row, reactions: [...(row.reactions ?? []).filter((item) => !(item.user_id === me.id && item.emoji === emoji)), reaction] }));
      }
    } catch (cause) {
      patch(message, (row) => ({ ...row, reactions: message.reactions }));
      toast(cause instanceof Error ? cause.message : "ใส่อิโมจิไม่สำเร็จ ลองอีกครั้ง");
    }
  }

  const actions: MessageActions = {
    reply: setReplyTo,
    react: (message, emoji) => void react(message, emoji),
    edit: (message, content) => change(message, { content, edited_at: new Date().toISOString() }, { content }),
    pin: (message) => void change(message, { pinned_at: message.pinned_at ? null : new Date().toISOString() }, { pinned: !message.pinned_at }),
    copy: (message) => void navigator.clipboard.writeText(message.content ?? "").then(() => toast("คัดลอกแล้ว"), () => toast("คัดลอกไม่สำเร็จ")),
    remove: (message) => void (async () => {
      if (await confirm({ title: "ลบข้อความ", message: "ทุกคนในห้องจะไม่เห็นข้อความนี้อีก กู้คืนไม่ได้", confirmLabel: "ลบข้อความ", danger: true })) {
        await change(message, { deleted_at: new Date().toISOString() }, { deleted: true });
      }
    })(),
    toTask: canCreateTask ? setTaskFrom : undefined,
  };

  async function linkTask(message: Message, task: { id: string; title: string }) {
    try {
      await chatWrite("PATCH", { target: "message", id: message.id, data: { linked_task_id: task.id } });
      patch(message, (row) => ({ ...row, linked_task_id: task.id, linked_task: { ...task, status: "pending" } }));
    } catch {
      toast("สร้างงานแล้ว แต่ยังผูกกับข้อความไม่ได้");
    }
  }

  const pinned = [...roomPins.filter((pin) => !messages.some((message) => message.id === pin.id)), ...messages.filter((message) => message.pinned_at && !message.deleted_at)];
  const gifs = useMemo(() => recentChatGifs(messages), [messages]);
  const lost = outgoing.find((item) => item.status === "failed" && item.threadId && item.threadId !== thread?.id);
  const mainOutgoing = outgoing.filter((item) => !item.threadId);
  const dm = isPrivate(room);
  const canManage = !dm && (me.role === "admin" || room.created_by === me.id);
  const muted = isChatMuted(room);
  const manageItems = canManage ? [
    { label: "แก้ไขห้อง", icon: <Pencil size={16} />, onClick: onEdit },
    ...(room.name === "general" ? [] : [{ label: "ลบห้อง", icon: <Trash2 size={16} />, onClick: onDelete, danger: true }]),
  ] : [];
  const replyInThread = Boolean(thread && replyTo && (replyTo.thread_id === thread.id || replyTo.id === thread.id));

  return (
    <ChatDropZone
      disabled={false}
      onFiles={(files) => setDropped({ files, thread: thread?.id ?? null })}
      onError={toast}
      className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden"
    >
      <section aria-label={title} className="flex min-w-0 flex-1 flex-col">
        <h1 className="sr-only lg:hidden">{title}</h1>
        <header className="flex min-h-14 shrink-0 items-center gap-2 border-b border-border pl-4 pr-2 max-lg:hidden">
          {person ? <Avatar name={person.display_name} src={person.avatar_url} size="sm" /> : <Hash size={19} aria-hidden className="shrink-0 text-muted" />}
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-semibold">{title}</h1>
            {(muted || (room.description && !dm)) && <p className={`truncate text-sm ${muted ? "text-(--status-amber-fg)" : "text-muted"}`}>{muted ? chatMuteLabel(room) : room.description}</p>}
          </div>
          <button type="button" onClick={() => setMuting(true)} aria-label={`ตั้งค่าการแจ้งเตือน ${title}`} aria-haspopup="dialog" title={chatMuteLabel(room)} className={`flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-card-hover ${muted ? "text-(--status-amber-fg)" : "text-muted"}`}>{muted ? <BellOff size={18} /> : <Bell size={18} />}</button>
          {manageItems.length > 0 && <RowMenu items={manageItems} />}
        </header>
        <PageMenu><RowMenu onRail items={[{ label: muted ? "ปิดแจ้งเตือนอยู่" : "ตั้งค่าการแจ้งเตือน", icon: muted ? <BellOff size={16} /> : <Bell size={16} />, onClick: () => setMuting(true) }, ...manageItems]} /></PageMenu>
        {pinned.length > 0 && (
          <button type="button" onClick={() => setAsked(pinned.at(-1)!.id)} className={`flex min-h-11 w-full shrink-0 items-center gap-2 border-b border-border bg-surface-soft px-4 text-left text-sm hover:bg-card-hover ${thread ? "" : "min-[100rem]:hidden"}`}>
            <Pin size={14} aria-hidden className="shrink-0 text-accent" />
            <span className="min-w-0 flex-1 truncate">{pinned.at(-1)!.content || pinned.at(-1)!.file_name || "ข้อความที่ปักหมุด"}</span>
            {pinned.length > 1 && <span className="shrink-0 text-muted">อีก {pinned.length - 1}</span>}
          </button>
        )}
        {lost && (
          <button type="button" onClick={() => setThread(messages.find((message) => message.id === lost.threadId) ?? ({ id: lost.threadId, channel_id: room.id } as Message))} className="flex min-h-11 w-full shrink-0 items-center gap-2 bg-(--status-red-bg) px-4 text-left text-sm text-(--status-red-fg)">
            <span className="min-w-0 flex-1 truncate">ตอบในเธรดส่งไม่สำเร็จ: {lost.content || lost.file?.name || "ไฟล์แนบ"}</span>
            <span className="shrink-0 font-semibold">เปิดเธรด</span>
          </button>
        )}
        {error && messages.length > 0 && <p role="status" className="shrink-0 bg-(--status-amber-bg) px-4 py-2 text-sm text-(--status-amber-fg)">ยังเชื่อมต่อไม่ได้ กำลังลองใหม่ ข้อความที่เห็นอาจไม่ใช่ล่าสุด</p>}
        {loading ? <div className="flex-1 p-4"><ListSkeleton rows={6} label="กำลังโหลดข้อความ" /></div>
          : error && !messages.length ? <div className="flex-1 p-4"><ErrorState title="โหลดข้อความไม่สำเร็จ" description={error.message} onRetry={() => void reload()} /></div>
            : (
              <MessageList
                messages={messages}
                outgoing={mainOutgoing}
                me={me}
                profiles={profiles}
                actions={{ ...actions, thread: setThread }}
                jump={jump}
                stickRef={stick}
                older={{ hasMore, loading: loadingOlder, load: () => loadOlder().catch((cause) => { toast("โหลดข้อความก่อนหน้าไม่สำเร็จ ลองอีกครั้ง"); throw cause; }) }}
                empty={(
                  <div className="flex h-full flex-col items-center justify-center gap-2 px-4 text-center">
                    <p className="text-lg font-semibold">{dm ? `เริ่มคุยกับ ${title}` : `ยังไม่มีข้อความใน #${title}`}</p>
                    <p className="text-sm text-muted">{dm ? "เห็นกันเฉพาะสองคน" : room.description || "ทุกคนในทีมเห็นข้อความในห้องนี้"}</p>
                  </div>
                )}
              />
            )}
        <p role="status" className="mx-auto h-5 w-full max-w-212 shrink-0 truncate px-4 text-xs text-muted">{typing.length > 0 && typingText(typing.map((user) => user.display_name))}</p>
        <Composer
          roomId={room.id}
          threadId={null}
          placeholder="พิมพ์ข้อความ"
          me={me}
          profiles={profiles}
          gifs={gifs}
          replyTo={replyInThread ? null : replyTo}
          onClearReply={() => setReplyTo(null)}
          onSent={() => { stick.current = true; }}
          onTyping={onTyping}
          onStopTyping={onStopTyping}
          dropped={dropped?.thread ? null : dropped}
          shortcut={!thread}
        />
      </section>
      {thread && (
        <ThreadPane
          key={thread.id}
          roomId={room.id}
          root={thread}
          outgoing={outgoing}
          me={me}
          profiles={profiles}
          actions={actions}
          jump={jump}
          replyTo={replyInThread ? replyTo : null}
          dropped={dropped?.thread === thread.id ? dropped : null}
          onClearReply={() => setReplyTo(null)}
          onTyping={onTyping}
          onStopTyping={onStopTyping}
          onClose={closeThread}
        />
      )}
      {!thread && <RoomSide pinned={pinned} messages={messages} people={profiles.filter((profile) => profile.id !== me.id && profile.role !== "guest")} canMakeTask={Boolean(actions.toTask)} online={new Set(online)} dm={dm} onPin={setAsked} onPerson={onPerson} />}
      {muting && <ChatMuteDialog open onClose={() => setMuting(false)} channelId={room.id} title={title} preference={room} onUpdated={onMuted} />}
      {taskFrom && <TaskFromMessage message={taskFrom} place={dm ? "ส่วนตัว" : `#${title}`} onClose={() => setTaskFrom(null)} onLinked={(task) => void linkTask(taskFrom, task)} />}
    </ChatDropZone>
  );
}
