"use client";

import { useState } from "react";
import { ChevronRight, Download, FileText, HandCoins, Pencil, Plus, Receipt, Search, Send, Trash2 } from "lucide-react";
import { Button, Card, EmptyState, Modal, StatusStamp, type StatusTone } from "@/components/ui";
import { FormDisclosure } from "@/components/form-ui";
import { FilterTabs, RowMenu, SearchField, type RowMenuItem } from "@/components/mobile-ui";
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
import { DocumentSheet } from "./DocumentPreview";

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
  const option = "flex w-full items-center gap-3 rounded-lg border border-border bg-card p-4 text-left transition-colors hover:bg-card-hover touch-manipulation";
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

type Props = { invoices: Invoice[]; today: string; /** จอกว้าง: ตัวอย่างอยู่ข้างรายการ */ docked: boolean; selected?: Invoice; onCreate: () => void; onStart: (start: DocumentFormData) => void; onOpen: (invoice: Invoice) => void; onEdit: (invoice: Invoice) => void; onReceive: (invoice: Invoice) => void };

export function DocumentsTab({ invoices, today, docked, selected, onCreate, onStart, onOpen, onEdit, onReceive }: Props) {
  const { confirm, toast } = useActionFeedback();
  const [group, setGroup] = useState("all");
  const [query, setQuery] = useState("");
  const [gone, setGone] = useState<string[]>([]);
  const text = query.trim().toLocaleLowerCase("th");
  const found = invoices.filter((invoice) => !text || [invoice.title, invoice.doc_number, invoice.client?.name].some((value) => value?.toLocaleLowerCase("th").includes(text)));
  const inGroup = (key: string) => found.filter((invoice) => GROUPS.find((item) => item.key === key)?.types.includes(typeOf(invoice)));
  const shown = group === "all" ? found : inGroup(group);
  // ใบที่เพิ่งสร้างอาจยังไม่อยู่ในรายการที่โหลดไว้
  const picked = selected && !gone.includes(selected.id) ? invoices.find((invoice) => invoice.id === selected.id) ?? selected : undefined;
  const beside = docked ? picked ?? shown[0] : undefined;

  async function change(invoice: Invoice, method: "PATCH" | "DELETE", body: Record<string, unknown>, done: string) {
    try {
      await neonRequest("/api/neon/invoices", { method, body: JSON.stringify({ id: invoice.id, ...body }) });
      toast(done);
      if (method === "DELETE") setGone((ids) => [...ids, invoice.id]);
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

  const list = (
    <Card className={`overflow-clip max-lg:-mt-4 max-lg:border-t-0! max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!`}>
      <div className="space-y-3 border-b border-border p-4">
        <div className="flex items-center gap-2">
          <SearchField label="ค้นหาลูกค้า หัวข้อ หรือเลขที่" value={query} onChange={setQuery} className="lg:max-w-none" />
          <Button variant="secondary" onClick={onCreate} aria-label="สร้างเอกสาร"><Plus size={17} aria-hidden /> สร้าง</Button>
          <RowMenu items={[{ label: "ส่งออก CSV", icon: <Download size={16} />, onClick: exportCsv }]} />
        </div>
        <FilterTabs active={group} onChange={setGroup} tabs={[{ key: "all", label: "ทั้งหมด", count: found.length }, ...GROUPS.filter(({ key }) => key === group || inGroup(key).length).map(({ key, label }) => ({ key, label, count: inGroup(key).length }))]} />
      </div>
      {shown.length === 0 ? (
        <EmptyState
          icon={text ? <Search size={26} /> : <FileText size={26} />}
          title={text ? "ไม่พบเอกสารที่ค้นหา" : "ยังไม่มีเอกสาร"}
          description={text ? "ลองค้นด้วยชื่อลูกค้า หัวข้อ หรือเลขที่เอกสาร" : "เริ่มจากใบแจ้งหนี้หรือใบเสนอราคา"}
          action={text ? <Button variant="secondary" onClick={() => setQuery("")}>ล้างคำค้น</Button> : <Button onClick={onCreate}><Plus size={17} /> สร้างเอกสาร</Button>}
        />
      ) : (
        <ul className="divide-y divide-border" aria-label="เอกสารการเงิน">
          {shown.map((invoice) => {
            const stamp = stampOf(invoice, today);
            const left = leftOf(invoice);
            const on = beside?.id === invoice.id;
            return (
              <li key={invoice.id} className={`flex items-center gap-1 pr-2 ${on ? "bg-accent-soft" : "hover:bg-card-hover"}`}>
                <button type="button" onClick={() => onOpen(invoice)} aria-current={on || undefined} className="group grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] gap-x-3 py-2.5 pl-4 text-left touch-manipulation">
                  <span className="truncate font-medium group-hover:text-accent">{invoice.title}</span>
                  <span className="text-right font-semibold tabular-nums">{formatBaht(invoice.total_amount)}</span>
                  <span className="truncate text-sm text-muted">{[invoice.status === "partial" && left > 0 && stamp.tone === "red" ? `ค้างอีก ${formatBaht(left)}` : null, invoice.client?.name, [DOCUMENT_TYPE_LABELS[typeOf(invoice)], invoice.doc_number].filter(Boolean).join(" "), invoice.issue_date ? shortDay(invoice.issue_date.slice(0, 10), today) : null].filter(Boolean).join(" · ")}</span>
                  <span className="justify-self-end"><StatusStamp label={invoice.status === "partial" && left > 0 && stamp.tone !== "red" ? `ค้างอีก ${formatBaht(left)}` : stamp.label} tone={stamp.tone} /></span>
                </button>
                <RowMenu items={actions(invoice)} />
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
  if (!docked) return list;
  return (
    <div className="grid grid-cols-[26.25rem_minmax(0,1fr)] items-start gap-6">
      {list}
      {beside && (
        <section aria-label="ตัวอย่างเอกสาร" className="ticket-card sticky top-20 min-w-0 p-4">
          <h2 className="mb-3 truncate font-semibold">{[DOCUMENT_TYPE_LABELS[typeOf(beside)], beside.doc_number].filter(Boolean).join(" ")}</h2>
          <DocumentSheet key={beside.id} docked invoice={beside} onEdit={() => onEdit(beside)} />
        </section>
      )}
    </div>
  );
}
