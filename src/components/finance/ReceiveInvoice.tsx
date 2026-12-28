"use client";

import { useState } from "react";
import { Check, ChevronLeft, ChevronRight, FileText, Receipt } from "lucide-react";
import { Button, Input } from "@/components/ui";
import { AmountField, FormActions, FormDisclosure, FormError } from "@/components/form-ui";
import type { Invoice } from "@/lib/extras-types";
import { documentPayload } from "@/lib/finance/document-form";
import { toBaht, toSatang } from "@/lib/finance/amount";
import type { OwedRow } from "@/lib/finance/view";
import { buildReceiptFromInvoice } from "@/lib/invoice-documents";
import { formatBaht } from "@/lib/money";
import { neonRequest } from "@/lib/neon/client";
import { thaiDay } from "@/lib/thai-date";
import { useMoneyForm } from "./use-money-form";

type Props = {
  rows: OwedRow[];
  invoiceId?: string;
  onClose: () => void;
  onCreateInvoice: () => void;
  onOpenDocument: (invoice: Invoice) => void;
};

function PickInvoice({ rows, onPick, onCreateInvoice }: { rows: OwedRow[]; onPick: (id: string) => void; onCreateInvoice: () => void }) {
  const [query, setQuery] = useState("");
  const text = query.trim().toLocaleLowerCase("th");
  const shown = rows.filter(({ invoice }) => !text || [invoice.client?.name, invoice.title, invoice.doc_number].some((value) => value?.toLocaleLowerCase("th").includes(text)));
  if (!rows.length) {
    return (
      <div className="space-y-4 py-6 text-center">
        <p>ไม่มีใบแจ้งหนี้ที่ค้างจ่าย</p>
        <Button onClick={onCreateInvoice}><FileText size={17} /> สร้างใบแจ้งหนี้</Button>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      {rows.length > 5 && <Input aria-label="ค้นหาใบแจ้งหนี้" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="ค้นหาชื่อลูกค้าหรือชื่อใบ" />}
      <ul className="space-y-2" aria-label="เลือกใบแจ้งหนี้ที่ลูกค้าจ่าย">
        {shown.map(({ invoice, left, late }) => (
          <li key={invoice.id}>
            <button type="button" onClick={() => onPick(invoice.id)} className="flex w-full items-center gap-3 rounded-lg border border-border bg-card p-3.5 text-left transition-colors hover:bg-card-hover touch-manipulation">
              <span className="min-w-0 flex-1">
                <span className="block font-medium leading-snug">{invoice.client?.name ?? "ไม่ระบุลูกค้า"}</span>
                <span className="block truncate text-sm text-muted">{invoice.title}</span>
                {(late ?? 0) > 0 && <span className="block text-sm font-medium text-(--status-red-fg)">เลยกำหนด {late} วัน</span>}
              </span>
              <span className="shrink-0 font-semibold tabular-nums">{formatBaht(left)}</span>
              <ChevronRight size={18} aria-hidden className="shrink-0 text-muted" />
            </button>
          </li>
        ))}
      </ul>
      {!shown.length && <p className="py-6 text-center text-muted">ไม่พบใบแจ้งหนี้ที่ค้นหา</p>}
    </div>
  );
}

/** รับเงินแล้ว: บอกยอดที่เหลือ หรือชวนออกใบเสร็จเมื่อจ่ายครบ */
function Received({ invoice, amount, left, onClose, onOpenDocument }: { invoice: Invoice; amount: number; left: number; onClose: () => void; onOpenDocument: (invoice: Invoice) => void }) {
  const form = useMoneyForm();
  const [receipt, setReceipt] = useState<Invoice | null>(null);
  const paidUp = invoice.status === "paid";

  const createReceipt = () => form.run(async () => {
    const values = documentPayload(buildReceiptFromInvoice({ ...invoice, client_id: invoice.client_id ?? "" }));
    const saved = await neonRequest<{ invoice: Invoice }>("/api/neon/invoices", { method: "POST", body: JSON.stringify({ ...values, id: form.id }) });
    setReceipt({ ...saved.invoice, client: invoice.client });
  });

  return (
    <div className="space-y-5 text-center">
      <span className="check-pop mx-auto flex size-14 items-center justify-center rounded-full bg-(--status-green-bg) text-(--status-green-fg)"><Check size={28} aria-hidden /></span>
      <div role="status">
        <p className="text-lg font-semibold">{receipt ? `ออกใบเสร็จ ${receipt.doc_number ?? ""} แล้ว` : `รับเงิน ${formatBaht(amount)} แล้ว`}</p>
        <p className="mt-1 text-muted">{paidUp ? `${invoice.client?.name ?? invoice.title} จ่ายครบแล้ว` : `เหลือค้างอีก ${formatBaht(left)}`}</p>
      </div>
      <FormError message={form.error} />
      <FormActions>
        <Button variant="secondary" onClick={onClose}>เสร็จแล้ว</Button>
        {receipt && <Button onClick={() => onOpenDocument(receipt)}><FileText size={17} /> เปิดใบเสร็จ</Button>}
        {!receipt && paidUp && <Button loading={form.saving} onClick={() => void createReceipt()}><Receipt size={17} /> ออกใบเสร็จ</Button>}
      </FormActions>
    </div>
  );
}

function PaymentForm({ row, onBack, onSaved }: { row: OwedRow; onBack?: () => void; onSaved: (invoice: Invoice, amount: number, left: number) => void }) {
  const { invoice, left, paid } = row;
  const [touched, setTouched] = useState(false);
  const form = useMoneyForm(touched);
  // ยังไม่พิมพ์เอง = ตามยอดค้างล่าสุดเสมอ (ยอดอาจเปลี่ยนหลังเปิดฟอร์ม)
  const [typed, setTyped] = useState<string | null>(null);
  const amount = typed ?? String(left);
  const [paidAt, setPaidAt] = useState(() => thaiDay());
  const [method, setMethod] = useState(invoice.payment_method || "โอนเงิน");
  const [note, setNote] = useState("");
  const value = parseFloat(amount);
  const valid = Number.isFinite(value) && value > 0;
  const after = valid ? toBaht(toSatang(left) - toSatang(value)) : left;

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    void form.run(async () => {
      const saved = await neonRequest<{ invoice: Invoice }>("/api/neon/invoices/payments", {
        method: "POST",
        body: JSON.stringify({ id: form.id, invoice_id: invoice.id, amount: value, paid_at: paidAt, payment_method: method, note }),
      });
      onSaved({ ...saved.invoice, client: invoice.client }, value, after);
    });
  };

  return (
    <div className="@container">
    <form onSubmit={submit} onChange={() => setTouched(true)} className="grid gap-5 @2xl:grid-cols-2 @2xl:gap-x-8">
      <div className="min-w-0 space-y-5">
      <FormError message={form.error} />
      {onBack && <button type="button" onClick={onBack} disabled={form.saving} className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-accent hover:bg-card-hover"><ChevronLeft size={18} aria-hidden /> เลือกใบอื่น</button>}
      <div className="rounded-2xl bg-surface-soft p-4">
        <p className="font-semibold leading-snug">{invoice.client?.name ?? "ไม่ระบุลูกค้า"}</p>
        <p className="text-sm text-muted wrap-anywhere">{[invoice.title, invoice.doc_number].filter(Boolean).join(" · ")}</p>
        <p className="mt-2 text-sm tabular-nums">ค้างอยู่ <span className="text-base font-semibold">{formatBaht(left)}</span>{paid > 0 && <span className="text-muted"> จากทั้งใบ {formatBaht(invoice.total_amount)}</span>}</p>
      </div>
      <AmountField
        label="รับเงินครั้งนี้"
        tone="income"
        value={amount}
        onChange={setTyped}
        shortcuts={[{ label: "เต็มจำนวน", value: left }, { label: "ครึ่งหนึ่ง", value: toBaht(Math.round(toSatang(left) / 2)) }]}
        hint={!valid ? undefined : after > 0 ? `เหลือค้างอีก ${formatBaht(after)}` : after < 0 ? <span className="font-medium text-(--status-red-fg)">เกินยอดค้าง {formatBaht(-after)}</span> : "จ่ายครบใบนี้พอดี"}
      />
      </div>
      <div className="min-w-0 space-y-5">
      <Input label="วันที่รับเงิน" type="date" value={paidAt} max={thaiDay()} onChange={(event) => setPaidAt(event.target.value)} required />
      <FormDisclosure title="ช่องทางและหมายเหตุ" hint={method}>
        <Input label="ช่องทางที่ลูกค้าจ่าย" value={method} maxLength={500} onChange={(event) => setMethod(event.target.value)} />
        <Input label="หมายเหตุ" value={note} maxLength={2000} onChange={(event) => setNote(event.target.value)} />
      </FormDisclosure>
      </div>
      <div className="contents [&>*]:@2xl:col-span-2"><FormActions><Button type="submit" loading={form.saving} disabled={!valid || after < 0}>บันทึกรับเงิน{valid ? ` ${formatBaht(value)}` : ""}</Button></FormActions></div>
    </form>
    </div>
  );
}

export function ReceiveInvoice({ rows, invoiceId, onClose, onCreateInvoice, onOpenDocument }: Props) {
  const [picked, setPicked] = useState(invoiceId);
  const [done, setDone] = useState<{ invoice: Invoice; amount: number; left: number } | null>(null);
  if (done) return <Received {...done} onClose={onClose} onOpenDocument={onOpenDocument} />;
  const row = rows.find(({ invoice }) => invoice.id === picked);
  if (row) return <PaymentForm key={row.invoice.id} row={row} onBack={rows.length > 1 ? () => setPicked(undefined) : undefined} onSaved={(invoice, amount, left) => setDone({ invoice, amount, left })} />;
  return (
    <div className="space-y-4">
      {picked && <p className="rounded-lg bg-surface-soft px-4 py-3 text-sm">ใบแจ้งหนี้ใบนี้จ่ายครบแล้วหรือถูกลบไป เลือกใบอื่นที่ยังค้างได้</p>}
      <PickInvoice rows={rows} onPick={setPicked} onCreateInvoice={onCreateInvoice} />
    </div>
  );
}
