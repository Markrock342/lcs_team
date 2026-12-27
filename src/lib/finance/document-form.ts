import type { Invoice } from "@/lib/extras-types";
import { computeAmountInWords, getReceiptSourceId, type DocumentFormData, type DocumentType } from "@/lib/invoice-documents";
import { linesTotal, sumBaht } from "./amount";

const vatOf = (form: DocumentFormData) => parseFloat(form.vat_amount || "0") || 0;
export const formTotal = (form: DocumentFormData) => sumBaht([linesTotal(form.line_items), vatOf(form)]);

/** สิ่งที่ส่งให้ server ยอดรวมและจำนวนเงินตัวอักษร server คิดเอง */
export function documentPayload(form: DocumentFormData) {
  return {
    client_id: form.client_id || null,
    title: form.title,
    status: form.status,
    due_date: form.due_date || null,
    notes: form.notes || null,
    document_type: form.document_type,
    doc_number: form.doc_number || null,
    issue_date: form.issue_date || null,
    payment_method: form.payment_method || null,
    vat_amount: vatOf(form),
    line_items: form.line_items,
    document_meta: form.document_meta,
  };
}

export function invoiceToForm(invoice: Invoice): DocumentFormData {
  const vat = invoice.vat_amount ?? 0;
  return {
    document_type: (invoice.document_type ?? "invoice") as DocumentType,
    client_id: invoice.client_id ?? "",
    title: invoice.title,
    doc_number: invoice.doc_number ?? "",
    issue_date: invoice.issue_date ?? "",
    status: invoice.status,
    due_date: invoice.due_date ?? "",
    payment_method: invoice.payment_method ?? "",
    notes: invoice.notes ?? "",
    vat_amount: String(vat),
    // เอกสารเก่าที่ไม่มีรายการ: ราคาคือยอดก่อน VAT ไม่งั้น VAT ถูกบวกสองรอบ
    line_items: invoice.line_items?.length ? invoice.line_items : [{ description: invoice.title, quantity: 1, unit: "หน่วย", unitPrice: sumBaht([invoice.total_amount, -vat]) }],
    document_meta: (invoice.document_meta as DocumentFormData["document_meta"]) ?? {},
  };
}

/** ข้อมูลสำหรับแผ่นเอกสาร ยอดสุทธิรวม VAT แล้ว */
export function previewOf(form: DocumentFormData) {
  const total = formTotal(form);
  return { ...form, total_amount: total, amount_in_words: computeAmountInWords(total) };
}

export const receiptFor = (invoices: Invoice[], invoiceId: string) =>
  invoices.find((invoice) => invoice.document_type === "receipt" && getReceiptSourceId(invoice.document_meta) === invoiceId);
