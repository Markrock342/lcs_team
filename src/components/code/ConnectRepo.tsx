"use client";

import Link from "next/link";
import { useState } from "react";
import { ListSkeleton } from "@/components/Skeleton";
import { Button, Input, Modal, Select } from "@/components/ui";
import { FormActions, FormError } from "@/components/form-ui";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { useData } from "@/lib/data/use-data";
import { parseGitHubRepository } from "@/lib/github-url";
import { neonRequest } from "@/lib/neon/client";
import type { Client } from "@/lib/types";

/** เชื่อมลิงก์ GitHub กับโปรเจกต์ในขั้นตอนเดียว เฉพาะแอดมิน */
export function ConnectRepo({ onClose }: { onClose: () => void }) {
  const { toast } = useActionFeedback();
  const { data, error: loadError } = useData<{ clients: Client[] }>("/api/neon/clients");
  const [project, setProject] = useState("");
  const [url, setUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const chosen = data?.clients.find((client) => client.id === project);
  const wrong = Boolean(url.trim()) && !parseGitHubRepository(url);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving || !chosen || !url.trim() || wrong) return;
    setSaving(true);
    setError("");
    try {
      await neonRequest("/api/neon/clients", { method: "PATCH", body: JSON.stringify({ id: chosen.id, repo_url: url, expected: { repo_url: chosen.repo_url } }) });
      toast(`เชื่อม repository กับ ${chosen.name} แล้ว`);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "เชื่อม repository ไม่สำเร็จ ลองอีกครั้ง");
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={() => { if (!saving) onClose(); }} guard title="เชื่อม repository">
      {!data ? (loadError ? <FormError message={loadError.message} /> : <ListSkeleton rows={3} label="กำลังโหลดโปรเจกต์" />) : !data.clients.length ? (
        <p>ต้องมีโปรเจกต์ก่อน <Link href="/clients?create=1" className="font-semibold text-accent hover:underline">สร้างโปรเจกต์</Link></p>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <FormError message={error} />
          <Select label="โปรเจกต์" value={project} required onChange={(event) => setProject(event.target.value)}>
            <option value="">เลือกโปรเจกต์</option>
            {data.clients.map((client) => <option key={client.id} value={client.id}>{client.name}{client.repo_url ? " (เชื่อมแล้ว)" : ""}</option>)}
          </Select>
          {chosen?.repo_url && <p className="text-sm text-(--status-amber-fg)">โปรเจกต์นี้เชื่อมกับ {parseGitHubRepository(chosen.repo_url) ?? chosen.repo_url} อยู่ ลิงก์ใหม่จะแทนของเดิม</p>}
          <div>
            <Input label="ลิงก์ GitHub" inputMode="url" value={url} required placeholder="https://github.com/ทีม/โปรเจกต์" aria-invalid={wrong} onChange={(event) => setUrl(event.target.value)} />
            {wrong && <p className="mt-1.5 text-sm text-(--status-red-fg)">ใส่ลิงก์หน้าแรกของ repository บน GitHub</p>}
          </div>
          <FormActions><Button type="submit" loading={saving} disabled={!chosen || !url.trim() || wrong}>เชื่อม repository</Button></FormActions>
        </form>
      )}
    </Modal>
  );
}
