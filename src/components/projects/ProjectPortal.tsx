"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, MessageCircle, Share2, ThumbsUp, Wrench } from "lucide-react";
import { Button, Card, CardHeader } from "@/components/ui";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { neonRequest } from "@/lib/neon/client";
import type { ProjectPart } from "./use-project";

const WHEN = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const FEEDBACK = {
  approved: { label: "อนุมัติงาน", icon: ThumbsUp, tone: "text-(--status-green-fg)" },
  changes_requested: { label: "ขอให้แก้งาน", icon: Wrench, tone: "text-(--status-amber-fg)" },
  comment: { label: "ความคิดเห็นในงาน", icon: MessageCircle, tone: "text-accent" },
} as const;

export function ProjectPortal({ data, api, onOpenTask }: ProjectPart & { onOpenTask: (id: string) => void }) {
  const { client } = data;
  const { confirm, toast } = useActionFeedback();
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const enabled = Boolean(client.portal_enabled);
  const path = client.portal_token ? `/portal/${client.portal_token}` : null;

  const messages = [
    ...data.portalComments.map((item, index) => ({ key: `c${index}`, at: item.created_at, author: item.author_name, text: item.content as string | null, kind: "comment" as const, task: null as { id: string; title: string } | null })),
    ...data.portalFeedback.map((item, index) => ({ key: `f${index}`, at: item.created_at, author: item.author_name, text: item.comment, kind: item.status, task: { id: item.task_id, title: item.task_title ?? "งาน" } })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  async function toggle() {
    if (enabled && !(await confirm({ title: "ปิดพอร์ทัลลูกค้า", message: "ลูกค้าจะเปิดลิงก์เดิมไม่ได้จนกว่าจะเปิดใหม่ ความคิดเห็นที่มีอยู่ไม่หาย", confirmLabel: "ปิดพอร์ทัล" }))) return;
    setSaving(true);
    try {
      await neonRequest("/api/neon/clients", { method: "PATCH", body: JSON.stringify({ id: client.id, portal_enabled: !enabled }) });
      await api.reload();
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "เปลี่ยนสถานะพอร์ทัลไม่สำเร็จ ลองอีกครั้ง");
    }
    setSaving(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${path}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2_000);
    } catch {
      toast("คัดลอกไม่สำเร็จ เปิดพอร์ทัลแล้วคัดลอกจากแถบที่อยู่แทน");
    }
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <Card>
        <CardHeader title="พอร์ทัลลูกค้า" icon={<Share2 size={18} aria-hidden className="text-accent" />} />
        <div className="space-y-4 p-4">
          <p className="text-sm text-muted">
            {enabled
              ? "ลูกค้าที่มีลิงก์เห็นงานหลัก ความคืบหน้า ไฟล์ และใบแจ้งหนี้ที่ส่งแล้ว พร้อมแสดงความคิดเห็นได้ ไม่ต้องล็อกอิน"
              : "เปิดพอร์ทัลแล้วส่งลิงก์ให้ลูกค้าดูความคืบหน้า ไฟล์ และใบแจ้งหนี้ที่ส่งแล้วได้เอง ไม่ต้องล็อกอิน"}
          </p>
          {api.canEdit ? (
            <div className="flex flex-wrap gap-2">
              {enabled && path && (
                <>
                  <Button onClick={() => void copy()}>{copied ? <Check size={17} /> : <Copy size={17} />}{copied ? "คัดลอกแล้ว" : "คัดลอกลิงก์"}</Button>
                  <a href={path} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-4 text-sm hover:bg-card-hover">ดูแบบที่ลูกค้าเห็น <ExternalLink size={15} aria-hidden /></a>
                </>
              )}
              <Button variant={enabled ? "ghost" : "primary"} loading={saving} onClick={() => void toggle()}>{enabled ? "ปิดพอร์ทัล" : "เปิดพอร์ทัล"}</Button>
            </div>
          ) : <p className="text-sm font-medium">{enabled ? "เปิดใช้งานอยู่" : "ยังไม่ได้เปิด"}</p>}
        </div>
      </Card>

      <Card>
        <CardHeader title="ความคิดเห็นจากลูกค้า" icon={<MessageCircle size={18} aria-hidden className="text-accent" />} />
        {messages.length ? (
          <ul className="divide-y divide-border">
            {messages.map((item) => {
              const { label, icon: Icon, tone } = FEEDBACK[item.kind];
              return (
                <li key={item.key} className="flex gap-3 px-4 py-3">
                  <Icon size={18} aria-hidden className={`mt-0.5 shrink-0 ${tone}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-muted"><span className="font-semibold text-foreground">{item.author}</span>{item.task && ` · ${label}`} · {WHEN.format(new Date(item.at))}</p>
                    {item.text && <p className="mt-0.5 whitespace-pre-wrap wrap-anywhere">{item.text}</p>}
                    {item.task && <button type="button" onClick={() => onOpenTask(item.task!.id)} className="flex min-h-11 max-w-full items-center text-left text-sm font-semibold text-accent hover:underline"><span className="truncate">{item.task.title}</span></button>}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : <p className="p-4 text-sm text-muted">ยังไม่มีความคิดเห็น เมื่อลูกค้าตอบในพอร์ทัลจะขึ้นที่นี่</p>}
      </Card>
    </div>
  );
}
