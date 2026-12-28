"use client";

import Link from "next/link";
import { Code2, ExternalLink, FileText, Mail, MessageCircle, Phone } from "lucide-react";
import { CLIENT_LINK_FIELDS } from "@/lib/constants";
import { parseGitHubRepository } from "@/lib/github-url";
import { shortDay, thaiDay } from "@/lib/thai-date";
import { projectMessages } from "./project-messages";
import type { ProjectPart } from "./use-project";

const LINE = "flex min-h-10 items-center gap-2.5 text-sm hover:text-accent";
const SHOWN = 3;
export const isWebLink = (url: string) => /^https?:\/\//i.test(url);

function Part({ title, more, onMore, children }: { title: string; more: string; onMore: () => void; children: React.ReactNode }) {
  return (
    <section className="px-4 pb-3 pt-2">
      <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">{title}</h2><button type="button" onClick={onMore} className="-mr-2 min-h-8 min-w-8 rounded-lg px-2 text-sm font-medium text-accent hover:underline" aria-label={`${more}${title}`}>{more}</button></div>
      {children}
    </section>
  );
}

/** ข้อมูลที่ต้องหยิบใช้ระหว่างทำงาน อยู่ข้างรายการงานบนจอคอม มือถือดูจากแท็บ */
export function ProjectRail({ data, canEdit, onTab }: { data: ProjectPart["data"]; canEdit: boolean; onTab: (tab: "files" | "portal" | "info") => void }) {
  const { client, files } = data;
  const links = CLIENT_LINK_FIELDS.filter((field) => client[field.key] && isWebLink(client[field.key]!));
  const repository = parseGitHubRepository(client.repo_url);
  const messages = projectMessages(data);
  const contact = client.contact_name || client.contact_phone || client.contact_email;
  const add = canEdit ? "เพิ่ม" : "ดู";
  const none = (text: string) => <p className="text-sm text-muted">{text}</p>;

  return (
    <div className="ticket-card divide-y divide-border">
      <Part title="ผู้ติดต่อ" more={contact ? "ดู" : add} onMore={() => onTab("info")}>
        {client.contact_name && <p className="text-sm">{client.contact_name}</p>}
        {client.contact_phone && <a href={`tel:${client.contact_phone}`} className={LINE}><Phone size={16} aria-hidden className="shrink-0 text-muted" />{client.contact_phone}</a>}
        {client.contact_email && <a href={`mailto:${client.contact_email}`} className={LINE}><Mail size={16} aria-hidden className="shrink-0 text-muted" /><span className="min-w-0 wrap-anywhere">{client.contact_email}</span></a>}
        {!contact && none("ยังไม่มีผู้ติดต่อ")}
      </Part>
      <Part title="ลิงก์" more={links.length ? "ดู" : add} onMore={() => onTab("files")}>
        {repository && <Link href={`/code?repo=${encodeURIComponent(repository)}`} className={LINE}><Code2 size={16} aria-hidden className="shrink-0 text-muted" />ดูโค้ด</Link>}
        {links.map((field) => <a key={field.key} href={client[field.key]!} target="_blank" rel="noopener noreferrer" className={LINE}><ExternalLink size={16} aria-hidden className="shrink-0 text-muted" />{field.label}</a>)}
        {!links.length && !repository && none("ยังไม่มีลิงก์")}
      </Part>
      <Part title="ไฟล์" more={files.length > SHOWN ? `ดูทั้งหมด ${files.length} ` : files.length ? "ดู" : add} onMore={() => onTab("files")}>
        {files.slice(0, SHOWN).map((file) => (
          <a key={file.id} href={isWebLink(file.file_url) ? file.file_url : undefined} target="_blank" rel="noopener noreferrer" className={LINE}>
            <FileText size={16} aria-hidden className="shrink-0 text-muted" /><span className="min-w-0 flex-1 truncate">{file.name}</span><span className="shrink-0 text-xs text-muted">{shortDay(thaiDay(new Date(file.created_at)))}</span>
          </a>
        ))}
        {!files.length && none("ยังไม่มีไฟล์")}
      </Part>
      <Part title="ความคิดเห็นจากลูกค้า" more="ดู" onMore={() => onTab("portal")}>
        {messages.slice(0, SHOWN).map((item) => (
          <div key={item.key} className="flex gap-2.5 py-1.5 text-sm">
            <MessageCircle size={16} aria-hidden className="mt-0.5 shrink-0 text-muted" />
            <p className="min-w-0"><span className="font-medium">{item.author}</span> <span className="line-clamp-2 text-muted wrap-anywhere">{item.text || item.task?.title}</span></p>
          </div>
        ))}
        {!messages.length && none(client.portal_enabled ? "ยังไม่มีความคิดเห็น" : "ยังไม่ได้เปิดพอร์ทัลลูกค้า")}
      </Part>
    </div>
  );
}
