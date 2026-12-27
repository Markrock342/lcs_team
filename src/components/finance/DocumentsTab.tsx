"use client";

import { useState } from "react";
import { ChevronRight, Download, FileText, HandCoins, Pencil, Plus, Receipt, Search, Send, Trash2 } from "lucide-react";
import { Button, EmptyState, Modal, StatusStamp, type StatusTone } from "@/components/ui";
import { FormDisclosure } from "@/components/form-ui";
import { FilterTabs, RowMenu, type RowMenuItem } from "@/components/mobile-ui";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { exportToCSV } from "@/lib/activity";
import { DOCUMENT_KITS } from "@/lib/document-kits";
import { INVOICE_STATUS_LABELS, type Invoice } from "@/lib/extras-types";
import { receiptFor } from "@/lib/finance/document-form";
import { isInvoice, leftOf } from "@/lib/finance/view";
import { DOCUMENT_TEMPLATES, DOCUMENT_TYPE_LABELS, buildReceiptFromInvoice, emptyForm, type DocumentFormData, type DocumentType } from "@/lib/invoice-documents";
import { formatBaht } from "@/lib/money";
import { neonRequest } from "@/lib/neon/client";
import { dayDiff, shortDay } from "@/lib/thai-date";

const typeOf = (invoice: Invoice) => (invoice.document_type ?? "invoice") as DocumentType;
const GROUPS: { key: string; label: string; types: DocumentType[] }[] = [
  { key: "invoice", label: "ใบแจ้งหนี้", types: ["invoice"] },
  { key: "receipt", label: "ใบเสร็จ", types: ["receipt"] },
  { key: "quotation", label: "ใบเสนอราคา", types: ["quotation", "proposal"] },
  { key: "agreement", label: "สัญญา", types: ["agreement"] },
];
const KINDS: { type: DocumentType; hint: string }[] = [
  { type: "invoice", hint: "แจ้งลูกค้าให้จ่ายเงิน ยอดจะขึ้นในค้างรับ" },
  { type: "quotation", hint: "เสนอราคาก่อนเริ่มงาน" },
  { type: "receipt", hint: "ใบแจ้งหนี้ที่จ่ายครบแล้ว กดออกใบเสร็จจากใบนั้นได้เลย" },
];

/** 3 ชนิดที่ใช้บ่อยอยู่บน เทมเพลตเฉพาะงานพับไว้ */
export function PickDocument({ onPick, onClose }: { onPick: (start: DocumentFormData) => void; onClose: () => void }) {
  const others = [...DOCUMENT_TEMPLATES.filter((template) => template.id !== "invoice" && template.id !== "receipt"), ...DOCUMENT_KITS.map((kit) => ({ id: kit.id, label: kit.name, build: kit.build }))];
  const option = "flex w-full items-center gap-3 rounded-xl border border-border bg-background p-4 text-left transition-colors hover:bg-card-hover touch-manipulation";
  return (
    <Modal open onClose={onClose} title="สร้างเอกสาร">
      <div className="space-y-2.5">
        {KINDS.map(({ type, hint }) => (
          <button key={type} type="button" className={option} onClick={() => onPick(emptyForm(type))}>
            <span className="min-w-0 flex-1"><span className="block font-semibold">{DOCUMENT_TYPE_LABELS[type]}</span><span className="block text-sm text-muted">{hint}</span></span>
            <ChevronRight size={18} aria-hidden className="shrink-0 text-muted" />
          </button>
        ))}
        <FormDisclosure title="เริ่มจากเทมเพลต" hint={`${others.length} แบบที่ทีมเคยใช้`}>
          {others.map((template) => <button key={template.id} type="button" className={option} onClick={() => onPick(template.build())}><FileText size={18} aria-hidden className="shrink-0 text-muted" />{template.label}</button>)}
        </FormDisclosure>
      </div>
    </Modal>
  );
}

function stampOf(invoice: Invoice, today: string): { label: string; tone: StatusTone } {
  const late = leftOf(invoice) > 0 && invoice.status !== "draft" && invoice.due_date ? dayDiff(invoice.due_date.slice(0, 10), today) : 0;
  if (late > 0) return { label: `เลยกำหนด ${late} วัน`, tone: "red" };
  if (typeOf(invoice) === "receipt") return { label: "รับเงินแล้ว", tone: "green" };
  const tone: Record<Invoice["status"], StatusTone> = { draft: "slate", sent: "blue", partial: "amber", paid: "green", overdue: "red" };
  return { label: INVOICE_STATUS_LABELS[invoice.status], tone: tone[invoice.status] };
}

type Props = { invoices: Invoice[]; today: string; onCreate: () => void; onStart: (start: DocumentFormData) => void; onOpen: (invoice: Invoice) => void; onEdit: (invoice: Invoice) => void; onReceive: (invoice: Invoice) => void };

export function DocumentsTab({ invoices, today, onCreate, onStart, onOpen, onEdit, onReceive }: Props) {
  const { confirm, toast } = useActionFeedback();
  const [group, setGroup] = useState("all");
  const [query, setQuery] = useState("");
  const text = query.trim().toLocaleLowerCase("th");
  const found = invoices.filter((invoice) => !text || [invoice.title, invoice.doc_number, invoice.client?.name].some((value) => value?.toLocaleLowerCase("th").includes(text)));
  const inGroup = (key: string) => found.filter((invoice) => GROUPS.find((item) => item.key === key)?.types.includes(typeOf(invoice)));
  const shown = group === "all" ? found : inGroup(group);

  async function change(invoice: Invoice, method: "PATCH" | "DELETE", body: Record<string, unknown>, done: string) {
    try {
      await neonRequest("/api/neon/invoices", { method, body: JSON.stringify({ id: invoice.id, ...body }) });
      toast(done);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "ทำรายการไม่สำเร็จ ลองอีกครั้ง");
    }
  }

  async function remove(invoice: Invoice) {
    const name = DOCUMENT_TYPE_LABELS[typeOf(invoice)];
    const agreed = await confirm({ title: `ลบ${name}`, message: `${[invoice.doc_number, invoice.title].filter(Boolean).join(" · ")}\nลบแล้วกู้คืนไม่ได้`, confirmLabel: `ลบ${name}`, danger: true });
    if (agreed) await change(invoice, "DELETE", {}, `ลบ${name}แล้ว`);
  }

  function actions(invoice: Invoice): RowMenuItem[] {
    const receipt = receiptFor(invoices, invoice.id);
    const items: RowMenuItem[] = [];
    if (leftOf(invoice) > 0) items.push({ label: "รับเงิน", icon: <HandCoins size={16} />, onClick: () => onReceive(invoice) });
    if (isInvoice(invoice) && invoice.status === "paid") items.push(receipt ? { label: "เปิดใบเสร็จ", icon: <Receipt size={16} />, onClick: () => onOpen(receipt) } : { label: "ออกใบเสร็จ", icon: <Receipt size={16} />, onClick: () => onStart(buildReceiptFromInvoice(invoice)) });
    if (invoice.status === "draft") items.push({ label: "ทำเครื่องหมายว่าส่งแล้ว", icon: <Send size={16} />, onClick: () => void change(invoice, "PATCH", { status: "sent", expected_updated_at: invoice.updated_at }, "เปลี่ยนเป็นส่งแล้ว") });
    items.push({ label: "แก้ไข", icon: <Pencil size={16} />, onClick: () => onEdit(invoice) });
    items.push({ label: "ลบ", icon: <Trash2 size={16} />, danger: true, onClick: () => void remove(invoice) });
    return items;
  }

  const exportCsv = () => exportToCSV("เอกสารการเงิน.csv", ["ประเภท", "เลขที่", "ลูกค้า", "หัวข้อ", "ยอดรวม", "ค้างรับ", "สถานะ", "ครบกำหนด"], shown.map((invoice) => [DOCUMENT_TYPE_LABELS[typeOf(invoice)], invoice.doc_number ?? "", invoice.client?.name ?? "", invoice.title, String(invoice.total_amount), String(leftOf(invoice)), stampOf(invoice, today).label, invoice.due_date?.slice(0, 10) ?? ""]));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-56">
          <span className="sr-only">ค้นหาเอกสาร</span>
          <Search size={16} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ค้นหาลูกค้า หัวข้อ หรือเลขที่" className="min-h-11 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-base" />
        </label>
        <Button variant="secondary" onClick={onCreate}><Plus size={17} aria-hidden /> สร้างเอกสาร</Button>
        <RowMenu items={[{ label: "ส่งออก CSV", icon: <Download size={16} />, onClick: exportCsv }]} />
      </div>
      <FilterTabs active={group} onChange={setGroup} tabs={[{ key: "all", label: "ทั้งหมด", count: found.length }, ...GROUPS.filter(({ key }) => key === group || inGroup(key).length).map(({ key, label }) => ({ key, label, count: inGroup(key).length }))]} />

      {shown.length === 0 ? (
        <EmptyState
          icon={text ? <Search size={26} /> : <FileText size={26} />}
          title={text ? "ไม่พบเอกสารที่ค้นหา" : "ยังไม่มีเอกสาร"}
          description={text ? "ลองค้นด้วยชื่อลูกค้า หัวข้อ หรือเลขที่เอกสาร" : "เริ่มจากใบแจ้งหนี้หรือใบเสนอราคา"}
          action={text ? <Button variant="secondary" onClick={() => setQuery("")}>ล้างคำค้น</Button> : <Button onClick={onCreate}><Plus size={17} /> สร้างเอกสาร</Button>}
        />
      ) : (
        <ul className="stagger space-y-2.5" aria-label="เอกสารการเงิน">
          {shown.map((invoice) => {
            const stamp = stampOf(invoice, today);
            const left = leftOf(invoice);
            return (
              <li key={invoice.id} className="ticket-card flex items-start gap-3 p-4">
                <button type="button" onClick={() => onOpen(invoice)} className="group flex min-w-0 flex-1 flex-wrap items-start gap-x-4 gap-y-1 text-left touch-manipulation">
                  <span className="min-w-0 flex-1 basis-52">
                    <span className="block font-semibold leading-snug wrap-anywhere group-hover:text-accent">{invoice.title}</span>
                    <span className="mt-0.5 block text-sm text-muted wrap-anywhere">{[DOCUMENT_TYPE_LABELS[typeOf(invoice)], invoice.doc_number, invoice.client?.name, invoice.issue_date ? shortDay(invoice.issue_date.slice(0, 10), today) : null].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <StatusStamp label={stamp.label} tone={stamp.tone} />
                    <span className="font-semibold tabular-nums sm:min-w-28 sm:text-right">{formatBaht(invoice.total_amount)}</span>
                  </span>
                  {invoice.status === "partial" && left > 0 && <span className="basis-full text-sm text-muted tabular-nums">ค้างอีก {formatBaht(left)}</span>}
                </button>
                <RowMenu items={actions(invoice)} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
