import type { PoolClient } from "pg";
import { sumBaht, vatOfPayment } from "./amount";
import { FinanceError, settledStatus } from "./payload";

type Row = Record<string, unknown>;
type Db = Pick<PoolClient, "query">;

/** รหัสเดิมส่งซ้ำ: ได้รายการเดิมถ้าเป็นเรื่องเดียวกัน ไม่งั้นบอกว่าบันทึกไปแล้ว */
export function sameOrStop(found: Row, sent: Row, fields: string[]) {
  const same = fields.every((field) => (typeof sent[field] === "number" ? Number(found[field]) === sent[field] : String(found[field] ?? "") === String(sent[field] ?? "")));
  if (!same) throw new FinanceError("รายการนี้บันทึกไปแล้วด้วยข้อมูลเดิม ปิดฟอร์มแล้วตรวจในรายการก่อน", 409);
}

/** เขียนประวัติใน transaction เดียวกับเงิน เงินบันทึกแล้วจึงต้องมีประวัติเสมอ */
export async function record(db: Db, userId: string, action: string, type: string, target: { id: string; title: string }, details: Row = {}) {
  await db.query(
    `INSERT INTO public.activity_logs (user_id, action, entity_type, entity_id, entity_title, details)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [userId, action, type, target.id, target.title.slice(0, 500), JSON.stringify(details)],
  );
}

export async function categoryId(db: Db, slug: string, type: "income" | "expense") {
  const { rows } = await db.query<{ id: string }>(`SELECT id FROM public.accounting_categories WHERE slug = $1 AND type = $2 LIMIT 1`, [slug, type]);
  if (!rows[0]) throw new FinanceError("ไม่พบหมวดบัญชีที่ตรงกับเงินเข้าหรือเงินออก แจ้งผู้ดูแลระบบ");
  return rows[0].id;
}

export type LedgerEntry = {
  type: "income" | "expense";
  amount: number;
  transaction_date: string;
  category_id: string;
  description: string;
  member_id?: string | null;
  client_id?: string | null;
  source_type?: "invoice_payment" | "team_payout" | "team_fund_contribution" | null;
  source_id?: string | null;
  vat_amount?: number;
  slip_url?: string | null;
  slip_file_name?: string | null;
  notes?: string | null;
};

/** ลงบัญชี 1 รายการ คืน null เมื่อรหัสนี้ลงไว้แล้ว · ที่มาเดียวกันมีแถวได้แถวเดียว ถ้ามีอยู่จะปรับให้ตรงและกู้คืน */
export async function postLedger(db: Db, userId: string, entry: LedgerEntry, id: string = crypto.randomUUID()) {
  const { rows } = await db.query(
    `INSERT INTO public.accounting_transactions
     (id, type, amount, transaction_date, category_id, description, member_id, client_id,
      source_type, source_id, vat_amount, slip_url, slip_file_name, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
     ON CONFLICT DO NOTHING RETURNING *`,
    [id, entry.type, entry.amount, entry.transaction_date, entry.category_id, entry.description,
      entry.member_id ?? null, entry.client_id ?? null, entry.source_type ?? null, entry.source_id ?? null,
      entry.vat_amount ?? 0, entry.slip_url ?? null, entry.slip_file_name ?? null, entry.notes ?? null, userId],
  );
  if (rows[0] || !entry.source_type) return (rows[0] as Row | undefined) ?? null;
  const existing = await db.query(
    `UPDATE public.accounting_transactions
     SET amount = $3, transaction_date = $4, category_id = $5, description = $6, client_id = $7, vat_amount = $8,
       created_by = COALESCE(created_by, $9), deleted_at = NULL, deleted_by = NULL, updated_at = NOW()
     WHERE source_type = $1 AND source_id = $2 RETURNING *`,
    [entry.source_type, entry.source_id, entry.amount, entry.transaction_date, entry.category_id, entry.description, entry.client_id ?? null, entry.vat_amount ?? 0, userId],
  );
  return (existing.rows[0] as Row | undefined) ?? null;
}

/** แก้ยอด VAT หรือลูกค้าหลังรับเงินแล้ว บัญชีของทุกงวดต้องตามใบแจ้งหนี้ */
export async function syncPaymentLedger(db: Db, userId: string, invoice: { id: string; total: number; vat: number; client_id: string | null }) {
  const { rows } = await db.query<{ id: string; amount: number }>(
    `SELECT id, amount::float8 AS amount FROM public.invoice_payments WHERE invoice_id = $1 ORDER BY created_at, id`,
    [invoice.id],
  );
  let before = 0;
  for (const payment of rows) {
    const after = sumBaht([before, payment.amount]);
    await db.query(
      `UPDATE public.accounting_transactions SET vat_amount = $2, client_id = $3, updated_by = $4, updated_at = NOW()
       WHERE source_type = 'invoice_payment' AND source_id = $1 AND deleted_at IS NULL`,
      [payment.id, vatOfPayment(invoice.vat, invoice.total, before, after), invoice.client_id, userId],
    );
    before = after;
  }
}

export async function paidSoFar(db: Db, invoiceId: string) {
  const { rows } = await db.query<{ paid: number }>(`SELECT COALESCE(sum(amount), 0)::float8 AS paid FROM public.invoice_payments WHERE invoice_id = $1`, [invoiceId]);
  return rows[0]?.paid ?? 0;
}

/** ยกเลิกการรับเงิน: เอางวดนั้นออกแล้วคิดสถานะใบแจ้งหนี้ใหม่ */
export async function cancelPayment(db: Db, paymentId: string) {
  const { rows } = await db.query<{ id: string; title: string; total: number }>(
    `SELECT i.id, i.title, i.total_amount::float8 AS total FROM public.invoices i
     WHERE i.id = (SELECT invoice_id FROM public.invoice_payments WHERE id = $1) FOR UPDATE`,
    [paymentId],
  );
  const invoice = rows[0];
  if (!invoice) return;
  const receipt = await linkedReceipt(db, invoice.id);
  if (receipt) throw new FinanceError(`ออกใบเสร็จ ${receipt.doc_number ?? receipt.title} แล้ว ลบใบเสร็จก่อนแล้วค่อยยกเลิกการรับเงิน`, 409);
  await db.query(`DELETE FROM public.invoice_payments WHERE id = $1`, [paymentId]);
  const status = settledStatus(invoice.total, await paidSoFar(db, invoice.id), "sent");
  await db.query(`UPDATE public.invoices SET status = $2, updated_at = NOW() WHERE id = $1`, [invoice.id, status]);
}

export async function linkedReceipt(db: Db, invoiceId: string) {
  const { rows } = await db.query<{ id: string; doc_number: string | null; title: string }>(
    `SELECT id, doc_number, title FROM public.invoices WHERE document_type = 'receipt' AND document_meta->>'source_invoice_id' = $1 LIMIT 1`,
    [invoiceId],
  );
  return rows[0] ?? null;
}

/** เงินที่รับแล้วแต่ไม่มีในบัญชี (ระบบเดิม: PM/เซลส์รับเงินแล้วไม่ลงบัญชี หรือลบแถวบัญชีแต่งวดชำระยังอยู่) */
export const UNPOSTED = `FROM public.invoice_payments p JOIN public.invoices i ON i.id = p.invoice_id
  WHERE p.amount > 0 AND NOT EXISTS (
    SELECT 1 FROM public.accounting_transactions a WHERE a.source_type = 'invoice_payment' AND a.source_id = p.id AND a.deleted_at IS NULL
  )`;
