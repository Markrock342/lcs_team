import { NextResponse } from "next/server";
import type { PoolClient } from "pg";
import { requireNeonPermission } from "@/lib/neon/auth";
import { queryNeon, withNeonTransaction } from "@/lib/neon/server";
import { clientJson, profileJson } from "@/lib/neon/columns";
import { vatOfPayment } from "@/lib/finance/amount";
import { FinanceError, changedSince, formId, id as readId, parseEntry, parseFund, parsePayout } from "@/lib/finance/payload";
import { UNPOSTED, cancelPayment, categoryId, postLedger, record, sameOrStop } from "@/lib/finance/records";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Row = Record<string, unknown>;

function normalizeMoney<T extends Row>(row: T) {
  return {
    ...row,
    amount: Number(row.amount ?? 0),
    vat_amount: row.vat_amount == null ? undefined : Number(row.vat_amount),
  };
}

const reply = (error: string, status: number) => NextResponse.json({ error }, { status });

function failed(error: unknown) {
  if (error instanceof FinanceError) return reply(error.message, error.status);
  // 23503 = คนหรือลูกค้าที่เลือกถูกลบไปแล้ว
  if ((error as { code?: string }).code === "23503") return reply("ไม่พบสมาชิกหรือลูกค้าที่เลือก โหลดใหม่แล้วลองอีกครั้ง", 409);
  console.error("[neon/accounting]", error);
  return reply("จัดการข้อมูลบัญชีไม่สำเร็จ ลองอีกครั้ง", 500);
}

export async function GET() {
  try {
    const auth = await requireNeonPermission("view_finance");
    if (!auth.ok) return reply(auth.error, auth.status);
    const [transactions, categories, payouts, unposted] = await Promise.all([
      queryNeon(`SELECT a.*,
        CASE WHEN c.id IS NULL THEN NULL ELSE to_jsonb(c) END AS category,
        ${profileJson("m")} AS member,
        ${clientJson("cl")} AS client,
        ${profileJson("u")} AS updater
        FROM public.accounting_transactions a
        LEFT JOIN public.accounting_categories c ON c.id = a.category_id
        LEFT JOIN public.profiles m ON m.id = a.member_id
        LEFT JOIN public.clients cl ON cl.id = a.client_id
        LEFT JOIN public.profiles u ON u.id = a.updated_by
        WHERE a.deleted_at IS NULL
        ORDER BY a.transaction_date DESC, a.created_at DESC`),
      queryNeon(`SELECT * FROM public.accounting_categories ORDER BY sort_order, name`),
      queryNeon(`SELECT p.*,
        ${profileJson("payer")} AS payer,
        ${profileJson("payee")} AS payee
        FROM public.team_payouts p
        LEFT JOIN public.profiles payer ON payer.id = p.payer_id
        LEFT JOIN public.profiles payee ON payee.id = p.payee_id
        ORDER BY p.paid_at DESC, p.created_at DESC LIMIT 5`),
      queryNeon<{ total: number }>(`SELECT count(*)::int AS total ${UNPOSTED}`),
    ]);
    return NextResponse.json({
      transactions: transactions.rows.map(normalizeMoney),
      categories: categories.rows,
      payouts: payouts.rows.map(normalizeMoney),
      unposted: unposted.rows[0]?.total ?? 0,
    });
  } catch (error) {
    return failed(error);
  }
}

async function savePayout(db: PoolClient, userId: string, data: Row) {
  const input = parsePayout(data);
  const { rows } = await db.query(
    `INSERT INTO public.team_payouts (id, payer_id, payee_id, amount, description, paid_at, slip_url, slip_file_name, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$2) ON CONFLICT (id) DO NOTHING RETURNING *`,
    [input.id, userId, input.payee_id, input.amount, input.description, input.paid_at, input.slip_url, input.slip_file_name, input.notes],
  );
  if (!rows[0]) {
    const saved = await db.query(`SELECT * FROM public.team_payouts WHERE id = $1 AND created_by = $2`, [input.id, userId]);
    sameOrStop(saved.rows[0] ?? {}, input, ["payee_id", "amount", "paid_at", "description", "notes", "slip_url"]);
    return { row: saved.rows[0], repeated: true };
  }
  await postLedger(db, userId, {
    type: "expense", amount: input.amount, transaction_date: input.paid_at, category_id: await categoryId(db, "team_payout", "expense"),
    description: input.description, member_id: input.payee_id, source_type: "team_payout", source_id: input.id,
    slip_url: input.slip_url, slip_file_name: input.slip_file_name, notes: input.notes,
  });
  await record(db, userId, "create", "payout", { id: input.id, title: input.description }, { amount: input.amount, payee_id: input.payee_id });
  return { row: rows[0], repeated: false };
}

async function saveFund(db: PoolClient, userId: string, data: Row) {
  const input = parseFund(data);
  const { rows } = await db.query(
    `INSERT INTO public.team_fund_contributions (id, contributor_id, amount, description, paid_at, slip_url, slip_file_name, notes, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (id) DO NOTHING RETURNING *`,
    [input.id, input.contributor_id, input.amount, input.description, input.paid_at, input.slip_url, input.slip_file_name, input.notes, userId],
  );
  if (!rows[0]) {
    const saved = await db.query(`SELECT * FROM public.team_fund_contributions WHERE id = $1 AND created_by = $2`, [input.id, userId]);
    sameOrStop(saved.rows[0] ?? {}, input, ["contributor_id", "amount", "paid_at", "description", "notes", "slip_url"]);
    return { row: saved.rows[0], repeated: true };
  }
  await postLedger(db, userId, {
    type: "income", amount: input.amount, transaction_date: input.paid_at, category_id: await categoryId(db, "team_fund", "income"),
    description: input.description, member_id: input.contributor_id, source_type: "team_fund_contribution", source_id: input.id,
    slip_url: input.slip_url, slip_file_name: input.slip_file_name, notes: input.notes,
  });
  await record(db, userId, "create", "fund_contribution", { id: input.id, title: input.description }, { amount: input.amount, contributor_id: input.contributor_id });
  return { row: rows[0], repeated: false };
}

async function saveEntry(db: PoolClient, userId: string, data: Row) {
  const id = formId(data.id);
  const { category_slug, ...input } = parseEntry(data);
  const row = await postLedger(db, userId, { ...input, category_id: await categoryId(db, category_slug, input.type) }, id);
  if (!row) {
    const saved = await db.query(`SELECT * FROM public.accounting_transactions WHERE id = $1 AND created_by = $2`, [id, userId]);
    sameOrStop(saved.rows[0] ?? {}, input, ["type", "amount", "transaction_date", "description", "vat_amount", "client_id", "member_id", "notes", "slip_url"]);
    return { row: saved.rows[0], repeated: true };
  }
  await record(db, userId, "create", "accounting_transaction", { id, title: input.description }, { amount: input.amount, type: input.type, category: category_slug });
  return { row, repeated: false };
}

/** ลงบัญชีให้เงินที่รับไว้ก่อนหน้านี้แต่ยังไม่มีในบัญชี */
async function postMissing(db: PoolClient, userId: string) {
  const { rows } = await db.query<{ id: string; invoice_id: string; amount: number; paid_at: string; note: string | null; title: string; client_id: string | null; total: number; vat: number; before: number }>(
    `SELECT p.id, p.invoice_id, p.amount::float8 AS amount, p.paid_at, p.note, i.title, i.client_id,
       i.total_amount::float8 AS total, COALESCE(i.vat_amount, 0)::float8 AS vat,
       (SELECT COALESCE(sum(b.amount), 0)::float8 FROM public.invoice_payments b
        WHERE b.invoice_id = p.invoice_id AND (b.created_at, b.id) < (p.created_at, p.id)) AS before
     ${UNPOSTED} ORDER BY p.created_at`,
  );
  if (!rows.length) return 0;
  const category = await categoryId(db, "client_payment", "income");
  let posted = 0;
  for (const payment of rows) {
    const row = await postLedger(db, userId, {
      type: "income", amount: payment.amount, transaction_date: payment.paid_at, category_id: category, description: payment.title,
      client_id: payment.client_id, source_type: "invoice_payment", source_id: payment.id,
      vat_amount: vatOfPayment(payment.vat, payment.total, payment.before, payment.before + payment.amount), notes: payment.note,
    });
    if (row) posted += 1;
  }
  if (posted) await record(db, userId, "create", "accounting_transaction", { id: rows[0].id, title: `ลงบัญชีเงินที่รับไว้ก่อนหน้า ${posted} รายการ` }, { payments: rows.map((payment) => payment.id) });
  return posted;
}

export async function POST(request: Request) {
  try {
    const auth = await requireNeonPermission("view_finance");
    if (!auth.ok) return reply(auth.error, auth.status);
    const { userId } = auth.context;
    const body = (await request.json()) as { resource?: unknown; data?: Row };
    const data = body.data ?? {};
    if (body.resource === "post-missing") {
      return NextResponse.json({ posted: await withNeonTransaction((db) => postMissing(db, userId)) });
    }
    const save = { payout: savePayout, fund: saveFund, transaction: saveEntry }[String(body.resource)];
    if (!save) return reply("ประเภทข้อมูลไม่ถูกต้อง", 400);
    const { row, repeated } = await withNeonTransaction((db) => save(db, userId, data));
    return NextResponse.json({ row: normalizeMoney(row) }, { status: repeated ? 200 : 201 });
  } catch (error) {
    return failed(error);
  }
}

/** รายการที่มาจากใบแจ้งหนี้ การโอนให้ทีม หรือกองกลาง แก้ได้แค่หลักฐานกับหมายเหตุ ยอดต้องตรงกับต้นทางเสมอ */
export async function PATCH(request: Request) {
  try {
    const auth = await requireNeonPermission("view_finance");
    if (!auth.ok) return reply(auth.error, auth.status);
    const { userId } = auth.context;
    const body = (await request.json()) as { id?: unknown; data?: Row; expected_updated_at?: unknown };
    const id = readId(body.id, "รหัสรายการ");
    const { category_slug, ...input } = parseEntry(body.data ?? {});
    return await withNeonTransaction(async (db) => {
      const { rows } = await db.query(`SELECT * FROM public.accounting_transactions WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`, [id]);
      const current = rows[0];
      if (!current) throw new FinanceError("ไม่พบรายการบัญชีนี้", 404);
      if (changedSince(current.updated_at, body.expected_updated_at)) throw new FinanceError("มีคนแก้รายการนี้ไปก่อนแล้ว โหลดใหม่แล้วลองอีกครั้ง", 409);
      const values: Row = current.source_type
        ? { slip_url: input.slip_url, slip_file_name: input.slip_file_name, notes: input.notes }
        : { ...input, category_id: await categoryId(db, category_slug, input.type) };
      if (current.source_type && (Number(current.amount) !== input.amount || current.transaction_date !== input.transaction_date || current.type !== input.type)) {
        throw new FinanceError("รายการนี้มาจากการรับหรือโอนเงิน แก้ยอดและวันที่ไม่ได้ ให้ยกเลิกแล้วบันทึกใหม่", 409);
      }
      const fields = Object.keys(values);
      const updated = await db.query(
        `UPDATE public.accounting_transactions SET ${fields.map((field, index) => `${field} = $${index + 3}`).join(", ")}, updated_by = $2, updated_at = NOW()
         WHERE id = $1 RETURNING *`,
        [id, userId, ...fields.map((field) => values[field])],
      );
      await record(db, userId, "update", "accounting_transaction", { id, title: current.description }, {
        from: { amount: Number(current.amount), date: current.transaction_date, type: current.type },
        to: { amount: input.amount, date: input.transaction_date, type: input.type },
      });
      return NextResponse.json({ row: normalizeMoney(updated.rows[0]) });
    });
  } catch (error) {
    return failed(error);
  }
}

const SOURCE_TABLE: Record<string, string> = { team_payout: "team_payouts", team_fund_contribution: "team_fund_contributions" };

/** ยกเลิกรายการ: ต้นทางถอยตามด้วยเสมอ ส่วนแถวบัญชียังเก็บไว้ดูย้อนหลัง */
export async function DELETE(request: Request) {
  try {
    const auth = await requireNeonPermission("view_finance");
    if (!auth.ok) return reply(auth.error, auth.status);
    const { userId } = auth.context;
    const body = (await request.json()) as { id?: unknown };
    const id = readId(body.id, "รหัสรายการ");
    await withNeonTransaction(async (db) => {
      const { rows } = await db.query(
        `UPDATE public.accounting_transactions SET deleted_at = NOW(), deleted_by = $1, updated_by = $1, updated_at = NOW()
         WHERE id = $2 AND deleted_at IS NULL RETURNING *`,
        [userId, id],
      );
      const entry = rows[0];
      if (!entry) throw new FinanceError("ไม่พบรายการบัญชีนี้", 404);
      if (entry.source_type === "invoice_payment") await cancelPayment(db, entry.source_id);
      const table = SOURCE_TABLE[entry.source_type];
      if (table) await db.query(`DELETE FROM public.${table} WHERE id = $1`, [entry.source_id]);
      await record(db, userId, "delete", "accounting_transaction", { id, title: entry.description }, { amount: Number(entry.amount), type: entry.type, date: entry.transaction_date, source: entry.source_type });
    });
    return NextResponse.json({ ok: true, id });
  } catch (error) {
    return failed(error);
  }
}
