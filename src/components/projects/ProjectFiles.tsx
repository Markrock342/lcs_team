"use client";

import Link from "next/link";
import { useState } from "react";
import { Code2, Download, ExternalLink, FileText, X } from "lucide-react";
import { Button, Card, CardHeader } from "@/components/ui";
import { DraftField } from "@/components/tasks/DraftField";
import { FileDrop } from "@/components/tasks/FileDrop";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { logActivity } from "@/lib/activity";
import { CLIENT_LINK_FIELDS } from "@/lib/constants";
import { neonRequest } from "@/lib/neon/client";
import type { PendingFile } from "@/lib/tasks/files";
import { shortDay, thaiDay } from "@/lib/thai-date";
import { downloadFile, uploadFile } from "@/lib/upload";
import { parseGitHubRepository } from "@/lib/github-url";
import { SplitView } from "@/components/SplitView";
import { isWebLink as safe } from "./ProjectRail";
import type { ProjectPart } from "./use-project";

const LINK = "inline-flex min-h-11 items-center gap-2 rounded-lg bg-surface-soft px-3.5 text-sm font-semibold text-accent hover:bg-card-hover";

export function ProjectFiles({ data, api }: ProjectPart) {
  const { client, files } = data;
  const { confirm, toast } = useActionFeedback();
  const [pending, setPending] = useState<PendingFile[]>([]);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState(false);
  const links = CLIENT_LINK_FIELDS.filter((field) => client[field.key] && safe(client[field.key]!));
  const repository = parseGitHubRepository(client.repo_url);

  async function upload(list: PendingFile[]) {
    const fresh = list.filter((item) => !item.error);
    setPending(list);
    if (uploading || !fresh.length) return;
    setUploading(true);
    const results = await Promise.all(fresh.map(async (item): Promise<PendingFile | null> => {
      let url = item.url;
      try {
        if (!url) {
          const uploaded = await uploadFile(item.file, "client-files");
          if (!uploaded.ok) return { ...item, error: uploaded.error };
          url = uploaded.url;
        }
        await neonRequest("/api/neon/client-files", { method: "POST", body: JSON.stringify({ client_id: client.id, name: item.file.name, file_url: url, file_type: item.file.type, file_size: item.file.size }) });
        void logActivity("upload", "client_file", client.id, item.file.name);
        return null;
      } catch (cause) {
        return { ...item, url, error: cause instanceof Error ? cause.message : "แนบไฟล์ไม่สำเร็จ" };
      }
    }));
    const failed = results.filter((item): item is PendingFile => Boolean(item));
    setPending([...list.filter((item) => item.error), ...failed]);
    setUploading(false);
    if (failed.length < fresh.length) toast(`แนบแล้ว ${fresh.length - failed.length} ไฟล์`);
  }

  async function remove(id: string, name: string) {
    if (!(await confirm({ title: "ลบไฟล์", message: `ลบ "${name}" ออกจากโปรเจกต์ กู้คืนไม่ได้ และลูกค้าจะไม่เห็นไฟล์นี้ในพอร์ทัล`, confirmLabel: "ลบไฟล์", danger: true }))) return;
    try {
      await neonRequest("/api/neon/client-files", { method: "DELETE", body: JSON.stringify({ id }) });
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "ลบไฟล์ไม่สำเร็จ ลองอีกครั้ง");
    }
  }

  return (
    <SplitView sideLabel="ลิงก์ของโปรเจกต์" from="lg" width="md" className="max-lg:-mt-4 max-lg:[&>aside]:order-first" side={<>
      <Card className="overflow-clip max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!">
        <CardHeader title="ลิงก์" action={api.canEdit && <Button variant="ghost" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? "เสร็จ" : "แก้ลิงก์"}</Button>} />
        {editing ? (
          <div className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-1">
            {CLIENT_LINK_FIELDS.map((field) => (
              <div key={field.key}>
                <DraftField framed label={field.label} placeholder={field.placeholder} readOnly={field.key === "repo_url" && !api.isAdmin} value={client[field.key] ?? ""} onSave={(next, seen) => api.save({ [field.key]: next.trim() || null }, { [field.key]: seen || null })} />
                {field.key === "repo_url" && !api.isAdmin && <p className="mt-1 text-sm text-muted">เฉพาะแอดมินที่เปลี่ยนได้</p>}
              </div>
            ))}
          </div>
        ) : links.length || repository ? (
          <div className="flex flex-wrap gap-2 p-4 lg:flex-col">
            {repository && <Link href={`/code?repo=${encodeURIComponent(repository)}`} className={LINK}><Code2 size={16} aria-hidden /> ดูโค้ด</Link>}
            {links.map((field) => <a key={field.key} href={client[field.key]!} target="_blank" rel="noopener noreferrer" className={LINK}>{field.label} <ExternalLink size={14} aria-hidden /></a>)}
          </div>
        ) : <p className="p-4 text-sm text-muted">ยังไม่มีลิงก์ เพิ่ม Figma เว็บทดสอบ หรือโฟลเดอร์งานไว้ที่เดียวกันได้</p>}
      </Card>
    </>}>
      <Card className="overflow-clip max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!">
        <CardHeader title="ไฟล์" description="ลูกค้าเห็นไฟล์เหล่านี้เมื่อเปิดพอร์ทัล" />
        {api.canEdit && (
          <div className="space-y-2 p-4">
            <FileDrop files={pending} disabled={uploading} onChange={(list) => void upload(list)} />
            {uploading && <p role="status" className="text-sm text-muted">กำลังแนบไฟล์</p>}
            {!uploading && pending.some((item) => item.error) && <Button variant="secondary" onClick={() => void upload(pending.map((item) => ({ ...item, error: undefined })))}>ลองแนบอีกครั้ง</Button>}
          </div>
        )}
        {files.length > 0 ? (
          <ul className="divide-y divide-border border-t border-border">
            {files.map((file) => (
              <li key={file.id} className="flex min-h-14 items-center gap-1 pl-4 pr-2">
                <FileText size={18} aria-hidden className="shrink-0 text-muted" />
                <a href={safe(file.file_url) ? file.file_url : undefined} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 px-2 py-2.5 hover:text-accent">
                  <span className="block truncate font-medium">{file.name}</span>
                  <span className="block text-sm text-muted">{shortDay(thaiDay(new Date(file.created_at)))}{file.file_size ? ` · ${(file.file_size / 1024 / 1024).toFixed(1)} MB` : ""}</span>
                </a>
                <button type="button" aria-label={`ดาวน์โหลด ${file.name}`} onClick={() => void downloadFile(file.file_url, file.name).catch(() => toast("ดาวน์โหลดไม่สำเร็จ ลองอีกครั้ง"))} className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-card-hover hover:text-foreground"><Download size={17} /></button>
                {api.canEdit && <button type="button" aria-label={`ลบ ${file.name}`} onClick={() => void remove(file.id, file.name)} className="flex size-11 items-center justify-center rounded-lg text-muted hover:bg-card-hover hover:text-(--status-red-fg)"><X size={17} /></button>}
              </li>
            ))}
          </ul>
        ) : <p className={`px-4 pb-4 text-sm text-muted ${api.canEdit ? "" : "pt-4"}`}>ยังไม่มีไฟล์</p>}
      </Card>
    </SplitView>
  );
}
