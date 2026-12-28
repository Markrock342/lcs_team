"use client";

import { useMemo, useRef } from "react";
import { X } from "lucide-react";
import { ErrorState } from "@/components/ui";
import { ListSkeleton } from "@/components/Skeleton";
import { recentChatGifs } from "@/lib/chat-gif";
import type { Outgoing } from "@/lib/chat/outbox";
import type { Message, Profile } from "@/lib/types";
import { Composer } from "./Composer";
import { MessageList } from "./MessageList";
import type { MessageActions } from "./MessageItem";
import { useThread } from "./use-chat";

/** ตอบต่อเฉพาะเรื่องเดียว ไม่ปนกับห้องหลัก */
export function ThreadPane({ roomId, root, outgoing, me, profiles, actions, jump, replyTo, dropped, onClearReply, onTyping, onStopTyping, onClose }: {
  roomId: string;
  root: Message;
  outgoing: Outgoing[];
  me: Profile;
  profiles: Profile[];
  actions: MessageActions;
  jump: { id: string } | null;
  replyTo: Message | null;
  dropped: { files: File[] } | null;
  onClearReply: () => void;
  onTyping: () => void;
  onStopTyping: () => void;
  onClose: () => void;
}) {
  const { data, error, loading, reload } = useThread(roomId, root.id);
  const stick = useRef(true);
  const messages = useMemo(() => data?.messages ?? [], [data]);
  const sending = outgoing.filter((item) => item.threadId === root.id && !messages.some((message) => message.id === item.id));

  return (
    <section aria-label="เธรด" className="layer-panel absolute inset-0 z-30 flex min-w-0 flex-col bg-card lg:static lg:w-96 lg:shrink-0 lg:border-l lg:border-border">
      <div className="flex min-h-14 items-center gap-2 border-b border-border pl-4 pr-2">
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">เธรด</h2>
          <p className="truncate text-sm text-muted">{root.content || root.file_name || "ข้อความ"}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="ปิดเธรด" className="flex size-11 items-center justify-center rounded-xl text-muted hover:bg-card-hover"><X size={18} /></button>
      </div>
      {loading ? <div className="flex-1 p-4"><ListSkeleton rows={3} label="กำลังโหลดเธรด" /></div>
        : error && !data ? <div className="flex-1 p-4"><ErrorState title="โหลดเธรดไม่สำเร็จ" description={error.message} onRetry={() => void reload()} /></div>
          : <MessageList messages={messages} outgoing={sending} me={me} profiles={profiles} actions={actions} jump={jump} stickRef={stick} />}
      <Composer
        roomId={roomId}
        threadId={root.id}
        placeholder="ตอบในเธรด"
        me={me}
        profiles={profiles}
        gifs={recentChatGifs(messages)}
        replyTo={replyTo}
        onClearReply={onClearReply}
        onSent={() => { stick.current = true; }}
        onTyping={onTyping}
        onStopTyping={onStopTyping}
        dropped={dropped}
        shortcut={false}
      />
    </section>
  );
}
