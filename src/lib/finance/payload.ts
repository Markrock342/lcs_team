import { bahtToText } from "@/lib/baht-text";
import { thaiDay } from "@/lib/thai-date";
import { MAX_BAHT, linesTotal, sumBaht, toBaht, toSatang } from "./amount";

/** ข้อความที่ผู้ใช้อ่านแล้วแก้เองได้ ส่งกลับหน้าจอได้ */
export class FinanceError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

type Body = Record<string, unknown>;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const blank = (value: unknown) => value === undefined || value === null || value === "";

export function id(value: unknown, label: string): string {
  if (typeof value !== "string" || !UUID_RE.test(value)) throw new FinanceError(`${label}ไม่ถูกต้อง`);
  return value;
}
const optionalId = (value: unknown, label: string) => (blank(value) ? null : id(value, label));

/** รหัสจากฟอร์ม กดซ้ำด้วยรหัสเดิมจะไม่ได้รายการซ้ำ */
export const formId = (value: unknown) => (blank(value) ? crypto.randomUUID() : id(value, "รหัสรายการ"));

function text(value: unknown, label: string, max: number): string | null {
  if (blank(value)) return null;
  if (typeof value !== "string" || value.length > max) throw new FinanceError(`${label}ไม่ถูกต้อง`);
  return value.trim() || null;
}
function requiredText(value: unknown, label: string, max: number): string {
  const found = text(value, label, max);
  if (!found) throw new FinanceError(`ใส่${label}ก่อนบันทึก`);
  return found;
}

function baht(value: unknown, label: string): number {
  const number = typeof value === "string" ? Number(value.replaceAll(",", "") || NaN) : value;
  if (typeof number !== "number" || !Number.isFinite(number) || number < 0 || number > MAX_BAHT) throw new FinanceError(`${label}ไม่ถูกต้อง`);
  if (Math.abs(number * 100 - Math.round(number * 100)) > 1e-4) throw new FinanceError(`${label}ใส่ทศนิยมได้ไม่เกิน 2 ตำแหน่ง`);
  return toBaht(toSatang(number));
}
function positive(value: unknown, label = "จำนวนเงิน"): number {
  const amount = baht(value, label);
  if (amount <= 0) throw new FinanceError(`${label}ต้องมากกว่า 0`);
  return amount;
}

function day(value: unknown, label: string): string {
  const at = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : null;
  if (!at || Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== value) throw new FinanceError(`${label}ไม่ถูกต้อง`);
  return value as string;
}
/** เงินที่เข้าหรือออกแล้ว ต้องไม่ใช่วันในอนาคต */
function pastDay(value: unknown, label: string): string {
  const found = day(value, label);
  if (found > thaiDay()) throw new FinanceError(`${label}ต้องไม่เกินวันนี้`);
  return found;
}

/** ลิงก์สลิปกลายเป็นปุ่มบนจอ จึงรับเฉพาะ http(s) */
function slip(data: Body) {
  if (blank(data.slip_url)) return { slip_url: null, slip_file_name: null };
  let link: URL | null = null;
  try { link = new URL(String(data.slip_url)); } catch { /* แจ้งด้านล่าง */ }
  if (!link || !["https:", "http:"].includes(link.protocol)) throw new FinanceError("ไฟล์หลักฐานไม่ถูกต้อง");
  return { slip_url: String(data.slip_url), slip_file_name: text(data.slip_file_name, "ชื่อไฟล์หลักฐาน", 500) };
}

export function parsePayment(body: Body) {
  return {
    id: formId(body.id),
    invoice_id: id(body.invoice_id, "ใบแจ้งหนี้"),
    amount: positive(body.amount),
    paid_at: pastDay(body.paid_at, "วันที่รับเงิน"),
    note: text(body.note, "หมายเหตุ", 2_000),
    payment_method: text(body.payment_method, "ช่องทางชำระ", 500),
  };
}

export function parsePayout(data: Body) {
  return {
    id: formId(data.id),
    payee_id: id(data.payee_id, "ผู้รับเงิน"),
    amount: positive(data.amount),
    description: requiredText(data.description, "รายการ", 500),
    paid_at: pastDay(data.paid_at, "วันที่โอน"),
    ...slip(data),
    notes: text(data.notes, "หมายเหตุ", 2_000),
  };
}

export function parseFund(data: Body) {
  return {
    id: formId(data.id),
    contributor_id: id(data.contributor_id, "ผู้จ่ายกองกลาง"),
    amount: positive(data.amount),
    description: text(data.description, "รายการ", 500) ?? "เก็บเงินกองกลาง",
    paid_at: pastDay(data.paid_at, "วันที่รับเงิน"),
    ...slip(data),
    notes: text(data.notes, "หมายเหตุ", 2_000),
  };
}

export function parseEntry(data: Body) {
  if (data.type !== "income" && data.type !== "expense") throw new FinanceError("เลือกเงินเข้าหรือเงินออก");
  const amount = positive(data.amount);
  const vat = blank(data.vat_amount) ? 0 : baht(data.vat_amount, "VAT ");
  if (vat > amount) throw new FinanceError("VAT ต้องไม่เกินจำนวนเงิน");
  return {
    type: data.type as "income" | "expense",
    amount,
    transaction_date: pastDay(data.transaction_date, "วันที่"),
    category_slug: requiredText(data.category_slug, "หมวด", 100),
    description: requiredText(data.description, "รายการ", 500),
    member_id: optionalId(data.member_id, "สมาชิก"),
    client_id: optionalId(data.client_id, "ลูกค้า"),
    vat_amount: vat,
    ...slip(data),
    notes: text(data.notes, "หมายเหตุ", 2_000),
  };
}

/* ---------- เอกสาร ---------- */

const STATUSES = ["draft", "sent", "partial", "paid", "overdue"];
const TYPES = ["invoice", "receipt", "proposal", "quotation", "agreement"];
export type InvoiceValues = Record<string, unknown>;

function lines(value: unknown) {
  if (blank(value)) return [];
  if (!Array.isArray(value) || value.length > 200) throw new FinanceError("รายการในเอกสารไม่ถูกต้อง");
  return value.map((raw) => {
    const line = (raw ?? {}) as Body;
    const quantity = Number(line.quantity);
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 1_000_000) throw new FinanceError("จำนวนในรายการไม่ถูกต้อง");
    return { description: text(line.description, "ชื่อรายการ", 2_000) ?? "", quantity, unit: text(line.unit, "หน่วย", 100) ?? "", unitPrice: baht(line.unitPrice ?? 0, "ราคาในรายการ") };
  });
}

const FIELD: Record<string, (value: unknown) => unknown> = {
  client_id: (value) => optionalId(value, "ลูกค้า"),
  title: (value) => requiredText(value, "หัวข้อเอกสาร", 500),
  status: (value) => { if (!STATUSES.includes(value as string)) throw new FinanceError("สถานะเอกสารไม่ถูกต้อง"); return value; },
  due_date: (value) => (blank(value) ? null : day(value, "วันครบกำหนด")),
  notes: (value) => text(value, "หมายเหตุ", 20_000),
  document_type: (value) => { if (!TYPES.includes(value as string)) throw new FinanceError("ประเภทเอกสารไม่ถูกต้อง"); return value; },
  doc_number: (value) => text(value, "เลขที่เอกสาร", 100),
  issue_date: (value) => (blank(value) ? null : day(value, "วันที่ออกเอกสาร")),
  payment_method: (value) => text(value, "ช่องทางชำระ", 500),
  document_meta: (value) => {
    if (blank(value)) return {};
    if (typeof value !== "object" || Array.isArray(value)) throw new FinanceError("ข้อมูลเอกสารไม่ถูกต้อง");
    return value;
  },
};

/** ยอดรวมคิดที่ server จากรายการ + VAT ไม่เชื่อยอดที่หน้าจอส่งมา */
function totals(body: Body) {
  const line_items = lines(body.line_items);
  const vat = blank(body.vat_amount) ? 0 : baht(body.vat_amount, "VAT ");
  const subtotal = line_items.length ? linesTotal(line_items) : baht(body.total_amount ?? 0, "ยอดรวม") - vat;
  const total = sumBaht([subtotal, vat]);
  if (subtotal < 0 || total > MAX_BAHT) throw new FinanceError("ยอดรวมไม่ถูกต้อง");
  return { line_items, vat_amount: vat, total_amount: total, amount_in_words: bahtToText(total) };
}

export function parseInvoice(body: Body): InvoiceValues {
  const filled: Body = { status: "draft", document_type: "invoice", ...body };
  const values = { ...Object.fromEntries(Object.entries(FIELD).map(([field, read]) => [field, read(filled[field])])), ...totals(filled) } as InvoiceValues;
  if (values.document_type === "invoice") {
    if (!values.client_id) throw new FinanceError("เลือกลูกค้าก่อนบันทึกใบแจ้งหนี้");
    if (values.status === "paid" || values.status === "partial") throw new FinanceError(USE_RECEIVE);
  }
  return values;
}

export const USE_RECEIVE = "บันทึกใบแจ้งหนี้ก่อน แล้วกดรับเงิน สถานะการจ่ายจะเปลี่ยนให้เอง";
const MONEY_FIELDS = ["line_items", "vat_amount", "total_amount"];

/** เฉพาะช่องที่ส่งมา ช่องอื่นไม่ถูกแตะ */
export function parseInvoiceChanges(body: Body): InvoiceValues {
  const changes: InvoiceValues = Object.fromEntries(Object.entries(FIELD).filter(([field]) => body[field] !== undefined).map(([field, read]) => [field, read(body[field])]));
  if (MONEY_FIELDS.some((field) => body[field] !== undefined)) {
    // ขาดช่องใดช่องหนึ่งแล้วคิดต่อ รายการเดิมหรือ VAT จะหายไปเงียบๆ
    if (body.line_items === undefined || body.vat_amount === undefined) throw new FinanceError("ข้อมูลยอดเงินไม่ครบ โหลดใหม่แล้วลองอีกครั้ง");
    Object.assign(changes, totals(body));
  }
  if (!Object.keys(changes).length) throw new FinanceError("ไม่มีข้อมูลที่จะแก้");
  return changes;
}

/** สถานะหลังรู้ยอดที่รับจริง ถ้ายังไม่เคยรับเงินใช้สถานะที่คนเลือก */
export function settledStatus(total: number, paid: number, unpaid: string) {
  if (paid <= 0) return unpaid;
  return toSatang(paid) >= toSatang(total) ? "paid" : "partial";
}

/** ตรวจว่ามีคนแก้ไปก่อนหรือไม่ จากเวลาแก้ล่าสุดที่หน้าจอเห็น */
export function changedSince(updatedAt: unknown, expected: unknown): boolean {
  if (blank(expected)) return false;
  return new Date(updatedAt as string).getTime() !== new Date(expected as string).getTime();
}

export function sourceInvoiceId(meta: unknown): string | null {
  const found = meta && typeof meta === "object" ? (meta as Body).source_invoice_id : null;
  return typeof found === "string" && UUID_RE.test(found) ? found : null;
}
