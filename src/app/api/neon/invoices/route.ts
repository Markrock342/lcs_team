import { NextResponse } from "next/server";
import type { PoolClient } from "pg";
import { requireNeonPermission } from "@/lib/neon/auth";
import { queryNeon, withNeonTransaction } from "@/lib/neon/server";
import { clientJson, hidePortalToken } from "@/lib/neon/columns";
import { normalizePgClient, normalizePgInvoice } from "@/lib/neon/normalize";
import { toSatang } from "@/lib/finance/amount";
import { FinanceError, USE_RECEIVE, changedSince, formId, id as readId, parseInvoice, parseInvoiceChanges, settledStatus, sourceInvoiceId, type InvoiceValues } from "@/lib/finance/payload";
import { linkedReceipt, paidSoFar, record, sameOrStop, syncPaymentLedger } from "@/lib/finance/records";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const JSON_FIELDS = ["line_items", "document_meta"];

const INVOICE_SELECT = `
  SELECT
    i.*,
    ${clientJson("c")} AS client,
    COALESCE(
      (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.paid_at, p.created_at)
       FROM public.invoice_payments p WHERE p.invoice_id = i.id),
      '[]'::jsonb
    ) AS payments
  FROM public.invoices i
  LEFT JOIN public.clients c ON c.id = i.client_id
`;

const reply = (error: string, status: number) => NextResponse.json({ error }, { status });

function failed(error: unknown, message: string) {
  if (error instanceof FinanceError) return reply(error.message, error.status);
  // 23503 = ลูกค้าที่เลือกถูกลบไปแล้ว
  if ((error as { code?: string }).code === "23503") return reply("ไม่พบลูกค้าที่เลือก โหลดใหม่แล้วลองอีกครั้ง", 409);
  console.error("[neon/invoices]", error);
  return reply(message, 500);
}

/** เทียบรายการในเอกสารกับที่บันทึกไว้ ไม่ขึ้นกับลำดับช่องใน jsonb */
const lineKey = (value: unknown) => JSON.stringify(((value ?? []) as Record<string, unknown>[]).map((line) => [line.description, Number(line.quantity), line.unit, Number(line.unitPrice)]));

const toDb = (field: string, value: unknown) => (JSON_FIELDS.includes(field) ? JSON.stringify(value) : value);
const slot = (field: string, index: number) => `$${index}${JSON_FIELDS.includes(field) ? "::jsonb" : ""}`;

/** ใบแจ้งหนี้หนึ่งใบออกใบเสร็จได้ครั้งเดียว และต้องรับเงินครบก่อน */
async function checkReceipt(db: PoolClient, values: InvoiceValues, ownId: string) {
  const sourceId = values.document_type === "receipt" ? sourceInvoiceId(values.document_meta) : null;
  if (!sourceId) return;
  const { rows } = await db.query(`SELECT status, document_type FROM public.invoices WHERE id = $1 FOR UPDATE`, [sourceId]);
  if (!rows[0] || (rows[0].document_type ?? "invoice") !== "invoice") throw new FinanceError("ไม่พบใบแจ้งหนี้ต้นทาง", 404);
  if (rows[0].status !== "paid") throw new FinanceError("รับเงินให้ครบก่อนออกใบเสร็จ", 409);
  const receipt = await linkedReceipt(db, sourceId);
  if (receipt && receipt.id !== ownId) throw new FinanceError(`ใบแจ้งหนี้นี้ออกใบเสร็จ ${receipt.doc_number ?? ""} แล้ว`, 409);
}

export async function GET() {
  try {
    const auth = await requireNeonPermission("manage_invoices");
    if (!auth.ok) return reply(auth.error, auth.status);
    const [invoiceResult, clientResult] = await Promise.all([
      queryNeon(`${INVOICE_SELECT} ORDER BY i.created_at DESC`),
      queryNeon(`SELECT * FROM public.clients ORDER BY name`),
    ]);
    return NextResponse.json({
      invoices: invoiceResult.rows.map(normalizePgInvoice),
      clients: clientResult.rows.map((row) => hidePortalToken(normalizePgClient(row), auth.context.profile.role)),
    });
  } catch (error) {
    return failed(error, "โหลดเอกสารไม่สำเร็จ");
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireNeonPermission("manage_invoices");
    if (!auth.ok) return reply(auth.error, auth.status);
    const body = (await request.json()) as Record<string, unknown>;
    const id = formId(body.id);
    const values = parseInvoice(body);
    const { userId } = auth.context;
    return await withNeonTransaction(async (db) => {
      await checkReceipt(db, values, id);
      const fields = Object.keys(values);
      const { rows } = await db.query(
        `INSERT INTO public.invoices (id, created_by, ${fields.join(", ")})
         VALUES ($1, $2, ${fields.map((field, index) => slot(field, index + 3)).join(", ")})
         ON CONFLICT (id) DO NOTHING RETURNING *`,
        [id, userId, ...fields.map((field) => toDb(field, values[field]))],
      );
      if (rows[0]) {
        await record(db, userId, "create", "invoice", rows[0], { type: values.document_type });
        return NextResponse.json({ invoice: normalizePgInvoice(rows[0]) }, { status: 201 });
      }
      // กดซ้ำ: คืนใบเดิมของคนเดิม
      const saved = await db.query(`SELECT * FROM public.invoices WHERE id = $1 AND created_by = $2`, [id, userId]);
      if (!saved.rows[0]) throw new FinanceError("บันทึกเอกสารไม่สำเร็จ ปิดฟอร์มแล้วสร้างใหม่", 409);
      // แก้ฟอร์มก่อนลองใหม่ ต้องไม่บอกว่าบันทึกแล้วทั้งที่ใบยังเป็นของเดิม
      const before = saved.rows[0];
      sameOrStop({ ...before, line_items: lineKey(before.line_items) }, { ...values, line_items: lineKey(values.line_items) }, ["title", "client_id", "document_type", "status", "total_amount", "vat_amount", "due_date", "notes", "line_items"]);
      return NextResponse.json({ invoice: normalizePgInvoice(saved.rows[0]) });
    });
  } catch (error) {
    return failed(error, "บันทึกเอกสารไม่สำเร็จ ลองอีกครั้ง");
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requireNeonPermission("manage_invoices");
    if (!auth.ok) return reply(auth.error, auth.status);
    const body = (await request.json()) as Record<string, unknown>;
    const id = readId(body.id, "รหัสเอกสาร");
    const changes = parseInvoiceChanges(body);
    const { userId } = auth.context;
    return await withNeonTransaction(async (db) => {
      const { rows } = await db.query(`SELECT *, total_amount::float8 AS total FROM public.invoices WHERE id = $1 FOR UPDATE`, [id]);
      const current = rows[0];
      if (!current) throw new FinanceError("ไม่พบเอกสารนี้", 404);
      if (changedSince(current.updated_at, body.expected_updated_at)) throw new FinanceError("มีคนแก้เอกสารนี้ไปก่อนแล้ว โหลดใหม่แล้วลองอีกครั้ง", 409);

      const type = (changes.document_type ?? current.document_type ?? "invoice") as string;
      const paid = await paidSoFar(db, id);
      if (type !== (current.document_type ?? "invoice")) throw new FinanceError("เปลี่ยนประเภทเอกสารไม่ได้ สร้างใบใหม่แทน", 409);
      const total = (changes.total_amount as number | undefined) ?? current.total;
      const vat = (changes.vat_amount as number | undefined) ?? Number(current.vat_amount ?? 0);
      const newTotal = toSatang(total) !== toSatang(current.total);
      const newMoney = newTotal || toSatang(vat) !== toSatang(Number(current.vat_amount ?? 0)) || (changes.client_id !== undefined && changes.client_id !== current.client_id);
      if (type === "invoice") {
        if (changes.client_id === null && current.client_id) throw new FinanceError("เลือกลูกค้าก่อนบันทึกใบแจ้งหนี้");
        if (newTotal && toSatang(total) < toSatang(paid)) throw new FinanceError(`ยอดใหม่ต่ำกว่าเงินที่รับแล้ว ${paid.toLocaleString("th-TH")} บาท`, 409);
        const receipt = newMoney ? await linkedReceipt(db, id) : null;
        if (receipt) throw new FinanceError(`ออกใบเสร็จ ${receipt.doc_number ?? receipt.title} แล้ว แก้ยอดหรือลูกค้าไม่ได้ ลบใบเสร็จก่อน`, 409);
        const wanted = (changes.status ?? current.status) as string;
        // จ่ายครบ/บางส่วน ต้องมาจากการรับเงินเท่านั้น ไม่งั้นเงินจะไม่เข้าบัญชี
        if (paid <= 0 && wanted !== current.status && (wanted === "paid" || wanted === "partial")) throw new FinanceError(USE_RECEIVE);
        changes.status = settledStatus(total, paid, wanted);
      }
      await checkReceipt(db, { document_type: type, document_meta: changes.document_meta }, id);

      const fields = Object.keys(changes);
      const updated = await db.query(
        `UPDATE public.invoices SET ${fields.map((field, index) => `${field} = ${slot(field, index + 2)}`).join(", ")}, updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [id, ...fields.map((field) => toDb(field, changes[field]))],
      );
      if (paid > 0 && newMoney) await syncPaymentLedger(db, userId, { id, total, vat, client_id: updated.rows[0].client_id });
      await record(db, userId, "update", "invoice", updated.rows[0], { type, fields, ...(newTotal && { from: current.total, to: total }) });
      return NextResponse.json({ invoice: normalizePgInvoice(updated.rows[0]) });
    });
  } catch (error) {
    return failed(error, "บันทึกเอกสารไม่สำเร็จ ลองอีกครั้ง");
  }
}

/** ลบได้เฉพาะเอกสารที่ยังไม่มีเงินหรือใบเสร็จผูกอยู่ */
export async function DELETE(request: Request) {
  try {
    const auth = await requireNeonPermission("manage_invoices");
    if (!auth.ok) return reply(auth.error, auth.status);
    const body = (await request.json()) as { id?: unknown };
    const id = readId(body.id, "รหัสเอกสาร");
    const { userId } = auth.context;
    return await withNeonTransaction(async (db) => {
      const { rows } = await db.query(`SELECT id, title, doc_number, document_type, total_amount FROM public.invoices WHERE id = $1 FOR UPDATE`, [id]);
      if (!rows[0]) throw new FinanceError("ไม่พบเอกสารนี้", 404);
      if ((await paidSoFar(db, id)) > 0) throw new FinanceError("รับเงินแล้ว ลบไม่ได้ ถ้าบันทึกผิดให้ฝ่ายบัญชียกเลิกการรับเงินก่อน", 409);
      const receipt = await linkedReceipt(db, id);
      if (receipt) throw new FinanceError(`ออกใบเสร็จ ${receipt.doc_number ?? receipt.title} แล้ว ลบใบเสร็จก่อน`, 409);
      await db.query(`DELETE FROM public.invoices WHERE id = $1`, [id]);
      await record(db, userId, "delete", "invoice", rows[0], { type: rows[0].document_type, doc_number: rows[0].doc_number, total: Number(rows[0].total_amount) });
      return NextResponse.json({ ok: true });
    });
  } catch (error) {
    return failed(error, "ลบเอกสารไม่สำเร็จ ลองอีกครั้ง");
  }
}
