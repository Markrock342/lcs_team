import { NextResponse } from "next/server";
import { requireNeonPermission } from "@/lib/neon/auth";
import { withNeonTransaction } from "@/lib/neon/server";
import { normalizePgInvoice, normalizePgPayment } from "@/lib/neon/normalize";
import { sumBaht, toBaht, toSatang, vatOfPayment } from "@/lib/finance/amount";
import { FinanceError, parsePayment, settledStatus } from "@/lib/finance/payload";
import { categoryId, paidSoFar, postLedger, record, sameOrStop } from "@/lib/finance/records";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type InvoiceRow = { id: string; title: string; status: string; document_type: string | null; client_id: string | null; total: number; vat: number };

/** รับเงินลูกค้า: งวดชำระ สถานะใบ บัญชี และประวัติ สำเร็จหรือล้มพร้อมกัน */
export async function POST(request: Request) {
  try {
    const auth = await requireNeonPermission("manage_invoices");
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const input = parsePayment((await request.json()) as Record<string, unknown>);
    const { userId } = auth.context;

    const result = await withNeonTransaction(async (db) => {
      // ล็อกใบแจ้งหนี้ก่อน สองคนรับเงินใบเดียวกันพร้อมกันจึงเห็นยอดของกันและกัน
      const { rows } = await db.query<InvoiceRow>(
        `SELECT id, title, status, document_type, client_id, total_amount::float8 AS total, COALESCE(vat_amount, 0)::float8 AS vat
         FROM public.invoices WHERE id = $1 FOR UPDATE`,
        [input.invoice_id],
      );
      const invoice = rows[0];
      if (!invoice) throw new FinanceError("ไม่พบใบแจ้งหนี้นี้", 404);

      const before = await db.query(`SELECT * FROM public.invoice_payments WHERE id = $1`, [input.id]);
      if (before.rows[0]) {
        sameOrStop(before.rows[0], input, ["invoice_id", "amount", "paid_at", "note"]);
        const current = await db.query(`SELECT * FROM public.invoices WHERE id = $1`, [invoice.id]);
        return { payment: before.rows[0], invoice: current.rows[0], repeated: true };
      }

      if ((invoice.document_type ?? "invoice") !== "invoice") throw new FinanceError("รับเงินได้เฉพาะใบแจ้งหนี้");
      if (invoice.status === "paid") throw new FinanceError("ใบนี้จ่ายครบแล้ว", 409);
      const paid = await paidSoFar(db, invoice.id);
      const left = toBaht(toSatang(invoice.total) - toSatang(paid));
      if (toSatang(input.amount) > toSatang(left)) {
        throw new FinanceError(`รับเกินยอดค้างไม่ได้ ใบนี้ค้างอยู่ ${Math.max(left, 0).toLocaleString("th-TH")} บาท`, 409);
      }
      const paidAfter = sumBaht([paid, input.amount]);
      const payment = await db.query(
        `INSERT INTO public.invoice_payments (id, invoice_id, amount, paid_at, note) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [input.id, invoice.id, input.amount, input.paid_at, input.note],
      );
      const updated = await db.query(
        `UPDATE public.invoices SET status = $2, payment_method = COALESCE($3, payment_method), updated_at = NOW() WHERE id = $1 RETURNING *`,
        [invoice.id, settledStatus(invoice.total, paidAfter, "sent"), input.payment_method],
      );
      await postLedger(db, userId, {
        type: "income",
        amount: input.amount,
        transaction_date: input.paid_at,
        category_id: await categoryId(db, "client_payment", "income"),
        description: invoice.title,
        client_id: invoice.client_id,
        source_type: "invoice_payment",
        source_id: input.id,
        vat_amount: vatOfPayment(invoice.vat, invoice.total, paid, paidAfter),
        notes: input.note ?? input.payment_method,
      });
      await record(db, userId, "payment", "invoice", invoice, { amount: input.amount, paid_at: input.paid_at });
      return { payment: payment.rows[0], invoice: updated.rows[0], repeated: false };
    });

    return NextResponse.json(
      { payment: normalizePgPayment(result.payment), invoice: normalizePgInvoice(result.invoice), status: result.invoice.status },
      { status: result.repeated ? 200 : 201 },
    );
  } catch (error) {
    if (error instanceof FinanceError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("[neon/invoice-payments]", error);
    return NextResponse.json({ error: "บันทึกรับเงินไม่สำเร็จ ลองอีกครั้ง" }, { status: 500 });
  }
}
