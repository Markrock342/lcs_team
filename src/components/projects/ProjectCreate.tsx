"use client";

import { useState } from "react";
import { Button, Input, Modal } from "@/components/ui";
import { FormActions, FormError } from "@/components/form-ui";
import { logActivity } from "@/lib/activity";
import { neonRequest } from "@/lib/neon/client";
import type { Client } from "@/lib/types";

/** สร้างด้วยชื่อกับลูกค้าก่อน รายละเอียดอื่นเติมในหน้าโปรเจกต์ */
export function ProjectCreate({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [id] = useState(() => crypto.randomUUID());
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving || !name.trim()) return;
    setSaving(true);
    setError("");
    try {
      const { client } = await neonRequest<{ client: Client }>("/api/neon/clients", { method: "POST", body: JSON.stringify({ id, name, company, status: "active" }) });
      void logActivity("create", "client", client.id, client.name);
      onCreated(client.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "สร้างโปรเจกต์ไม่สำเร็จ ลองอีกครั้ง");
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={() => { if (!saving) onClose(); }} guard title="สร้างโปรเจกต์">
      <form onSubmit={submit} className="space-y-5">
        <FormError message={error} />
        <Input data-autofocus label="ชื่อโปรเจกต์" value={name} maxLength={200} required placeholder="เช่น แอปสั่งอาหาร" enterKeyHint="next" onChange={(event) => setName(event.target.value)} />
        <Input label="ลูกค้า" value={company} maxLength={200} placeholder="ชื่อบริษัทหรือชื่อลูกค้า" autoComplete="organization" enterKeyHint="done" onChange={(event) => setCompany(event.target.value)} />
        <p className="text-sm text-muted">ผู้ติดต่อ ลิงก์ งบประมาณ และไฟล์ เติมทีหลังได้ในหน้าโปรเจกต์</p>
        <FormActions><Button type="submit" loading={saving} disabled={!name.trim()}>สร้างโปรเจกต์</Button></FormActions>
      </form>
    </Modal>
  );
}
