"use client";

import { useState } from "react";
import { FormActions, FormError } from "@/components/form-ui";
import { Button, Input, Modal, Textarea } from "@/components/ui";
import { logActivity } from "@/lib/activity";
import { slugifyChannelName } from "@/lib/channels";
import type { Room } from "@/lib/chat/rooms";
import type { Channel } from "@/lib/types";
import { chatWrite } from "./use-chat";

/** สร้างหรือแก้ห้อง ใช้ฟอร์มเดียวกัน */
export function RoomForm({ room, taken, onClose, onSaved }: { room?: Room; taken: string[]; onClose: () => void; onSaved: (room: Channel) => void }) {
  const [name, setName] = useState(room?.name ?? "");
  const [description, setDescription] = useState(room?.description ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const slug = slugifyChannelName(name);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!slug) return setError("ชื่อห้องใช้ได้เฉพาะตัวอักษร ตัวเลข และขีด");
    if (slug !== room?.name && taken.includes(slug)) return setError("มีห้องชื่อนี้แล้ว ใช้ชื่ออื่น");
    setSaving(true);
    setError("");
    const data = { name: slug, description: description.trim() || null };
    try {
      const { channel } = room
        ? await chatWrite<{ channel: Channel }>("PATCH", { target: "channel", id: room.id, data })
        : await chatWrite<{ channel: Channel }>("POST", { action: "channel", data });
      void logActivity(room ? "update" : "create", "channel", channel.id, slug);
      onSaved(channel);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "บันทึกห้องไม่สำเร็จ ลองอีกครั้ง");
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={() => { if (!saving) onClose(); }} guard title={room ? "แก้ไขห้อง" : "สร้างห้อง"}>
      <form onSubmit={submit} className="space-y-5">
        <FormError message={error} />
        <Input data-autofocus label="ชื่อห้อง" value={name} required maxLength={60} placeholder="เช่น งานดีไซน์" onChange={(event) => setName(event.target.value)} />
        {slug && slug !== name && <p className="-mt-3 text-sm text-muted">จะแสดงเป็น <span className="font-medium text-accent">#{slug}</span></p>}
        <Textarea label="คำอธิบาย" value={description} rows={2} placeholder="ห้องนี้ใช้คุยเรื่องอะไร" onChange={(event) => setDescription(event.target.value)} />
        <FormActions><Button type="submit" loading={saving} disabled={!name.trim()}>{room ? "บันทึกห้อง" : "สร้างห้อง"}</Button></FormActions>
      </form>
    </Modal>
  );
}
