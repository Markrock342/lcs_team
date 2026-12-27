import type { ChatGif } from "@/lib/chat-gif";
import type { Message } from "@/lib/types";

export type NewMessage = {
  userId: string;
  roomId: string;
  threadId: string | null;
  content: string | null;
  file: File | null;
  gif: ChatGif | null;
  task: { id: string; title: string } | null;
  replyTo: Message | null;
  mentionIds: string[];
};
export type Outgoing = NewMessage & { id: string; createdAt: string; /** queued = รอข้อความก่อนหน้าในห้องเดียวกัน */ status: "queued" | "uploading" | "sending" | "failed"; error?: string; fileUrl?: string };

type Tools = {
  upload: (file: File) => Promise<string>;
  post: (data: Record<string, unknown>) => Promise<Message>;
  onSent: (message: Message) => void;
};

/**
 * ข้อความที่กำลังส่ง: ขึ้นจอทันที ส่งทีละข้อความตามลำดับในห้องเดียวกัน
 * ล้มแล้วยังอยู่ให้ลองใหม่ ด้วยรหัสเดิมจึงไม่ได้ข้อความซ้ำ
 */
export function createOutbox(tools: Tools) {
  let items: Outgoing[] = [];
  const listeners = new Set<() => void>();
  const queues = new Map<string, Promise<void>>();
  const cancels = new Map<string, () => void>();
  const set = (next: Outgoing[]) => { items = next; listeners.forEach((notify) => notify()); };
  const update = (id: string, changes: Partial<Outgoing>) => set(items.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  const find = (id: string) => items.find((item) => item.id === id);
  const drop = (id: string) => set(items.filter((item) => item.id !== id));

  async function deliver(id: string) {
    const item = find(id);
    if (!item) return;
    try {
      let fileUrl = item.gif?.url ?? item.fileUrl ?? null;
      if (item.file && !fileUrl) {
        update(id, { status: "uploading" });
        // กดยกเลิกแล้วคิวต้องเดินต่อทันที ไม่รอไฟล์ที่ไม่ใช้แล้ว
        fileUrl = await Promise.race([tools.upload(item.file), new Promise<null>((stop) => cancels.set(id, () => stop(null)))]);
        cancels.delete(id);
        if (!find(id)) return;
      }
      update(id, { status: "sending", fileUrl: fileUrl ?? undefined });
      const message = await tools.post({
        id,
        channel_id: item.roomId,
        content: item.content,
        file_url: fileUrl,
        file_name: item.file?.name ?? item.gif?.name ?? null,
        file_type: item.file?.type || (item.gif ? "image/gif" : null),
        mentioned_ids: item.mentionIds,
        reply_to_id: item.replyTo?.id ?? null,
        thread_id: item.threadId,
        linked_task_id: item.task?.id ?? null,
      });
      tools.onSent(message);
      drop(id);
    } catch (cause) {
      cancels.delete(id);
      update(id, { status: "failed", error: cause instanceof Error ? cause.message : "ส่งไม่สำเร็จ" });
    }
  }

  function enqueue(id: string) {
    const roomId = find(id)!.roomId;
    const run = (queues.get(roomId) ?? Promise.resolve()).then(() => deliver(id));
    queues.set(roomId, run);
    return run;
  }

  return {
    get: () => items,
    subscribe(notify: () => void) {
      listeners.add(notify);
      return () => { listeners.delete(notify); };
    },
    send(message: NewMessage) {
      const item: Outgoing = { ...message, id: crypto.randomUUID(), createdAt: new Date().toISOString(), status: "queued" };
      set([...items, item]);
      return enqueue(item.id);
    },
    retry(id: string) {
      const item = find(id);
      if (item?.status !== "failed") return Promise.resolve();
      update(id, { status: "queued", error: undefined });
      return enqueue(id);
    },
    /** เอาออกได้เฉพาะก่อนส่งถึง server หรือหลังส่งล้ม */
    discard(id: string) {
      if (!find(id) || find(id)!.status === "sending") return;
      drop(id);
      cancels.get(id)?.();
    },
  };
}
