"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Mail, Phone, Trash2 } from "lucide-react";
import { Button, Card, CardHeader, Input, Modal, Select } from "@/components/ui";
import { FormActions, FormDisclosure, FormError } from "@/components/form-ui";
import { SplitView } from "@/components/SplitView";
import { DraftField } from "@/components/tasks/DraftField";
import { buildClientTimeline } from "@/lib/client-timeline";
import { CLIENT_STATUS_LABELS, PROJECT_TYPE_LABELS } from "@/lib/constants";
import { neonRequest } from "@/lib/neon/client";
import type { ClientStatus, ProjectType } from "@/lib/types";
import type { ProjectApi, ProjectPart } from "./use-project";

const WHEN = new Intl.DateTimeFormat("th-TH", { timeZone: "Asia/Bangkok", day: "numeric", month: "short", year: "2-digit", hour: "2-digit", minute: "2-digit" });
const CONTACT = "inline-flex min-h-11 items-center gap-2 rounded-lg bg-surface-soft px-3.5 text-sm font-semibold text-accent wrap-anywhere hover:bg-card-hover";

function DeleteProject({ data, api, onClose }: { data: ProjectPart["data"]; api: ProjectApi; onClose: () => void }) {
  const router = useRouter();
  const { client, files, invoices, portalComments, portalFeedback } = data;
  const [typed, setTyped] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const replies = portalComments.length + portalFeedback.length;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving || typed.trim() !== client.name.trim()) return;
    setSaving(true);
    try {
      await neonRequest("/api/neon/clients", { method: "DELETE", body: JSON.stringify({ id: client.id, name: typed }) });
      router.replace("/clients");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ลบโปรเจกต์ไม่สำเร็จ ลองอีกครั้ง");
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={() => { if (!saving) onClose(); }} title="ลบโปรเจกต์">
      {invoices.length > 0 ? (
        <div className="space-y-5">
          <p>โปรเจกต์นี้มีเอกสารการเงิน {invoices.length} ใบ จึงลบไม่ได้ เปลี่ยนเป็นพักงานแทน ข้อมูลทั้งหมดยังอยู่</p>
          <FormActions><Button onClick={() => { void api.save({ status: "paused" }); onClose(); }}>พักงานโปรเจกต์นี้</Button></FormActions>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-5">
          <FormError message={error} />
          <div className="space-y-2">
            <p>ลบแล้วกู้คืนไม่ได้ สิ่งที่จะหายไปด้วย</p>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
              <li>ไฟล์ของโปรเจกต์ {files.length} ไฟล์</li>
              <li>ความคิดเห็นจากลูกค้า {portalComments.length >= 50 || portalFeedback.length >= 50 ? `${replies} รายการขึ้นไป` : `${replies} รายการ`} และลิงก์พอร์ทัล</li>
              <li>งานไม่ถูกลบ แต่จะไม่ผูกกับโปรเจกต์นี้อีก</li>
            </ul>
          </div>
          <Input data-autofocus label={`พิมพ์ "${client.name}" เพื่อยืนยัน`} value={typed} autoComplete="off" onChange={(event) => setTyped(event.target.value)} />
          <FormActions>
            <Button type="button" variant="secondary" disabled={saving} onClick={() => { void api.save({ status: "paused" }); onClose(); }}>พักงานแทน</Button>
            <Button type="submit" variant="danger" loading={saving} disabled={typed.trim() !== client.name.trim()}>ลบโปรเจกต์</Button>
          </FormActions>
        </form>
      )}
    </Modal>
  );
}

export function ProjectInfo({ data, api }: ProjectPart) {
  const { client } = data;
  const readOnly = !api.canEdit;
  const [deleting, setDeleting] = useState(false);
  const timeline = buildClientTimeline({ activities: data.activities, tasks: [], invoices: data.invoices, files: data.files, portalComments: data.portalComments });
  type TextField = "name" | "company" | "contact_name" | "contact_phone" | "contact_email" | "description" | "notes";
  const text = (field: TextField, label: string, extra: { kind?: "text" | "long"; required?: boolean; placeholder?: string } = {}) => (
    <DraftField framed label={label} readOnly={readOnly} value={client[field] ?? ""} onSave={(next, seen) => api.save({ [field]: next.trim() || null }, { [field]: seen || null })} {...extra} />
  );

  return (
    <SplitView sideLabel="ผู้ติดต่อและประวัติ" from="xl" width="lg" className="max-lg:-mt-4" side={<>
      <Card className="overflow-clip max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!">
        <CardHeader title="ผู้ติดต่อ" />
        <div className="space-y-4 p-4">
          {(client.contact_phone || client.contact_email) && (
            <div className="flex flex-wrap gap-2">
              {client.contact_phone && <a href={`tel:${client.contact_phone}`} className={CONTACT}><Phone size={16} aria-hidden /> {client.contact_phone}</a>}
              {client.contact_email && <a href={`mailto:${client.contact_email}`} className={CONTACT}><Mail size={16} aria-hidden /> {client.contact_email}</a>}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
            <div className="sm:col-span-2 xl:col-span-1">{text("contact_name", "ชื่อผู้ติดต่อ")}</div>
            {!readOnly && <>{text("contact_phone", "เบอร์โทร")}{text("contact_email", "อีเมล")}</>}
          </div>
        </div>
      </Card>

      <FormDisclosure title="หมายเหตุและประวัติ" >
        {text("notes", "หมายเหตุ", { kind: "long" })}
        {timeline.length > 0 ? (
          <ol className="divide-y divide-border">
            {timeline.map((item) => {
              const body = <><span className="block wrap-anywhere font-medium">{item.title}</span><span className="block text-sm text-muted">{[item.subtitle, WHEN.format(new Date(item.date))].filter(Boolean).join(" · ")}</span></>;
              return <li key={item.id}>{item.link ? <Link href={item.link} className="block min-h-11 py-2.5 hover:text-accent">{body}</Link> : <div className="py-2.5">{body}</div>}</li>;
            })}
          </ol>
        ) : <p className="text-sm text-muted">ยังไม่มีประวัติ</p>}
      </FormDisclosure>

      {api.isAdmin && <Button variant="ghost" className="text-(--status-red-fg)!" onClick={() => setDeleting(true)}><Trash2 size={17} aria-hidden /> ลบโปรเจกต์นี้</Button>}
      {deleting && <DeleteProject data={data} api={api} onClose={() => setDeleting(false)} />}
    </>}>
      <Card className="overflow-clip max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!">
        <CardHeader title="ข้อมูลโปรเจกต์" description={readOnly ? undefined : "แก้ในช่องแล้วระบบบันทึกให้เอง"} />
        <div className="grid gap-4 p-4 sm:grid-cols-2">
          {text("name", "ชื่อโปรเจกต์", { required: true })}
          {text("company", "ลูกค้า")}
          <Select label="ประเภทงาน" disabled={readOnly} value={client.project_type} onChange={(event) => void api.save({ project_type: event.target.value as ProjectType })}>
            {Object.entries(PROJECT_TYPE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          <Select label="สถานะโปรเจกต์" disabled={readOnly} value={client.status} onChange={(event) => void api.save({ status: event.target.value as ClientStatus })}>
            {Object.entries(CLIENT_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          {api.canEdit && <DraftField framed label="งบประมาณ (บาท)" value={client.budget?.toString() ?? ""} onSave={(next, seen) => api.save({ budget: next.trim() || null }, { budget: seen || null })} />}
          <div className="sm:col-span-2">{text("description", "รายละเอียด", { kind: "long" })}</div>
        </div>
      </Card>
    </SplitView>
  );
}
