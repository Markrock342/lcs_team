"use client";

import { Plus, Trash2 } from "lucide-react";
import { Button, Input, Select, Textarea } from "@/components/ui";
import {
  computeAmountInWords,
  emptyLineItem,
  type DocumentFormData,
} from "@/lib/invoice-documents";
import { FormActions } from "@/components/form-ui";
import { formTotal } from "@/lib/finance/document-form";
import { INVOICE_STATUS_LABELS, type InvoiceStatus } from "@/lib/extras-types";
import { formatBaht } from "@/lib/money";
import type { Client } from "@/lib/types";

type Props = {
  form: DocumentFormData;
  clients: Client[];
  saving: boolean;
  editing?: boolean;
  /** มีเงินรับแล้ว สถานะจึงคิดจากยอดที่รับ เลือกเองไม่ได้ */
  received?: boolean;
  onChange: (form: DocumentFormData) => void;
  onSubmit: (e: React.FormEvent) => void;
};

export function InvoiceDocumentForm({
  form,
  clients,
  saving,
  editing = false,
  received = false,
  onChange,
  onSubmit,
}: Props) {
  const total = formTotal(form);
  // จ่ายบางส่วนและจ่ายครบเปลี่ยนเองเมื่อรับเงิน จึงเลือกเองได้แค่ร่างกับส่งแล้ว
  const statuses = [...new Set(["draft", "sent", form.status])] as InvoiceStatus[];

  function updateLine(i: number, patch: Partial<(typeof form.line_items)[0]>) {
    const line_items = form.line_items.map((item, idx) =>
      idx === i ? { ...item, ...patch } : item
    );
    onChange({ ...form, line_items });
  }

  function addLine() {
    onChange({ ...form, line_items: [...form.line_items, emptyLineItem()] });
  }

  function removeLine(i: number) {
    if (form.line_items.length <= 1) return;
    onChange({
      ...form,
      line_items: form.line_items.filter((_, idx) => idx !== i),
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Select
        label={form.document_type === "agreement" ? "ลูกค้า (ถ้ามี)" : "ลูกค้า *"}
        value={form.client_id}
        onChange={(e) => onChange({ ...form, client_id: e.target.value })}
        required={form.document_type !== "agreement"}
      >
        <option value="">เลือกลูกค้า</option>
        {clients.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </Select>

      <div className="grid grid-cols-2 gap-3">
        <Input
          label="เลขที่เอกสาร"
          value={form.doc_number}
          onChange={(e) => onChange({ ...form, doc_number: e.target.value })}
        />
        <Input
          label="วันที่"
          type="date"
          value={form.issue_date}
          onChange={(e) => onChange({ ...form, issue_date: e.target.value })}
        />
      </div>

      <Input
        label="หัวข้อ / ชื่อโครงการ *"
        value={form.title}
        onChange={(e) => onChange({ ...form, title: e.target.value })}
        required
      />

      <div className="grid grid-cols-2 gap-3">
        {form.document_type !== "receipt" && (
          <Select
            label="สถานะ"
            value={form.status}
            disabled={received}
            onChange={(e) => onChange({ ...form, status: e.target.value })}
          >
            {statuses.map((status) => (
              <option key={status} value={status}>
                {INVOICE_STATUS_LABELS[status]}
              </option>
            ))}
          </Select>
        )}
        <Input
          label="ช่องทางชำระ"
          value={form.payment_method}
          onChange={(e) => onChange({ ...form, payment_method: e.target.value })}
        />
      </div>

      {form.document_type === "invoice" && (
        <Input
          label="ครบกำหนดชำระ"
          type="date"
          value={form.due_date}
          onChange={(e) => onChange({ ...form, due_date: e.target.value })}
        />
      )}

      {form.document_type !== "agreement" && (
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-sm font-medium">รายการ</p>
          <button
            type="button"
            onClick={addLine}
            className="inline-flex min-h-11 items-center gap-1 rounded-xl px-2 text-sm font-medium text-accent hover:bg-card-hover"
          >
            <Plus size={14} /> เพิ่มแถว
          </button>
        </div>
        {form.line_items.map((item, i) => (
          <div
            key={i}
            className="grid grid-cols-12 gap-2 items-end bg-background/50 p-2 rounded-xl border border-border"
          >
            <div className="col-span-12 sm:col-span-5">
              <Input
                label={i === 0 ? "รายการ" : undefined}
                value={item.description}
                onChange={(e) => updateLine(i, { description: e.target.value })}
                placeholder="ค่าพัฒนาโปรแกรม"
              />
            </div>
            <div className="col-span-6 sm:col-span-2">
              <Input
                label={i === 0 ? "จำนวน" : undefined}
                aria-label="จำนวน"
                inputMode="decimal"
                type="number"
                min="0.01"
                step="any"
                value={item.quantity}
                onChange={(e) =>
                  updateLine(i, { quantity: parseFloat(e.target.value) || 1 })
                }
              />
            </div>
            <div className="col-span-6 sm:col-span-2">
              <Input
                label={i === 0 ? "หน่วย" : undefined}
                aria-label="หน่วย"
                value={item.unit}
                onChange={(e) => updateLine(i, { unit: e.target.value })}
              />
            </div>
            <div className="col-span-9 sm:col-span-2">
              <Input
                label={i === 0 ? "ราคา" : undefined}
                aria-label="ราคาต่อหน่วย"
                placeholder="ราคา"
                inputMode="decimal"
                type="number"
                min="0"
                step="0.01"
                value={item.unitPrice || ""}
                onChange={(e) =>
                  updateLine(i, { unitPrice: parseFloat(e.target.value) || 0 })
                }
              />
            </div>
            <div className="col-span-3 flex justify-end sm:col-span-1">
              <button
                type="button"
                onClick={() => removeLine(i)}
                className="flex min-h-11 min-w-11 items-center justify-center text-(--status-red-fg) hover:bg-(--status-red-bg) rounded-xl"
                aria-label="ลบรายการ"
              >
                <Trash2 size={18} />
              </button>
            </div>
          </div>
        ))}
        <p className="text-sm text-right text-muted">
          ยอดรวม <span className="text-accent font-semibold">{formatBaht(total)}</span>
        </p>
      </div>
      )}

      {form.document_type !== "proposal" && form.document_type !== "quotation" && form.document_type !== "agreement" && (
        <>
          <Input
            label="VAT (บาท)"
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            value={form.vat_amount}
            onChange={(e) => onChange({ ...form, vat_amount: e.target.value })}
          />
          <Input
            label="จำนวนเงินตัวอักษร"
            value={computeAmountInWords(total)}
            readOnly
          />
        </>
      )}

      <Textarea
        label="หมายเหตุ"
        value={form.notes}
        onChange={(e) => onChange({ ...form, notes: e.target.value })}
        rows={3}
        className="min-h-[4rem] resize-y"
      />

      <FormActions summary={`ยอดรวม ${formatBaht(total)}`}>
        <Button type="submit" loading={saving}>
          {editing ? "บันทึกการแก้ไข" : "บันทึกเอกสาร"}
        </Button>
      </FormActions>
    </form>
  );
}
