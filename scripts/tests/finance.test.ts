import assert from "node:assert/strict";
import test from "node:test";
import { loadSource, pureModules } from "./helpers-load-source.ts";

type Row = Record<string, unknown>;
type Call = { sql: string; params: unknown[] };
const me = "11111111-1111-4111-8111-111111111111";
const client = "22222222-2222-4222-8222-222222222222";
const invoiceId = "33333333-3333-4333-8333-333333333333";
const formId = "44444444-4444-4444-8444-444444444444";
const pure = pureModules();
const amount = pure["@/lib/finance/amount"] as Record<string, (...args: never[]) => number> & { linesTotal: (lines: Row[]) => number };
const payload = pure["@/lib/finance/payload"] as Record<string, (...args: unknown[]) => Row> & { settledStatus: (total: number, paid: number, unpaid: string) => string; changedSince: (a: unknown, b: unknown) => boolean };
const { thaiDay, shiftDay } = pure["@/lib/thai-date"] as { thaiDay: () => string; shiftDay: (day: string, by: number) => string };
const { bahtToText } = loadSource("src/lib/baht-text.ts", {});
const view = loadSource("src/lib/finance/view.ts", { "@/lib/thai-date": pure["@/lib/thai-date"], "./amount": amount });
const finance = loadSource("src/lib/finance.ts", { "@/lib/finance/amount": amount, "@/lib/finance/view": view, "@/lib/thai-date": pure["@/lib/thai-date"] });
const documents = loadSource("src/lib/invoice-documents.ts", { "@/lib/thai-date": pure["@/lib/thai-date"], "./baht-text": { bahtToText } });
const documentForm = loadSource("src/lib/finance/document-form.ts", { "@/lib/invoice-documents": documents, "./amount": amount });
const { hasPermission } = pure["@/lib/permissions"] as { hasPermission: (role: string, permission: string) => boolean };

/** โหลด API จริง จำลองเฉพาะตัวตนกับ DB และจดว่าคำสั่งไหนอยู่ใน transaction */
function api(path: string, answer: (call: Call) => Row[] | undefined, role = "accounting") {
  const calls: (Call & { inside: boolean })[] = [];
  let inside = false;
  const query = async (sql: string, params: unknown[] = []) => {
    calls.push({ sql, params, inside });
    const rows = answer({ sql, params }) ?? (sql.includes("accounting_categories") ? [{ id: "cat" }] : []);
    return { rows, rowCount: rows.length };
  };
  const loaded = loadSource(`src/app/api/${path}/route.ts`, {
    ...pure,
    "next/server": { NextResponse: { json: (body: unknown, init?: ResponseInit) => Response.json(body, init) } },
    "@/lib/neon/auth": { requireNeonPermission: async (permission: string) => (hasPermission(role, permission) ? { ok: true, context: { userId: me, profile: { id: me, role } } } : { ok: false, status: 403, error: "denied" }) },
    "@/lib/neon/server": { queryNeon: query, withNeonTransaction: async (run: (db: unknown) => unknown) => { inside = true; try { return await run({ query }); } finally { inside = false; } } },
  });
  const send = async (method: string, body: Row) => {
    const response: Response = await loaded[method](new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) }));
    return { status: response.status, body: (await response.json()) as Row };
  };
  const find = (part: string) => calls.filter((call) => call.sql.includes(part));
  return { send, calls, find };
}
const throws = (run: () => unknown, label: unknown) => assert.throws(run, () => true, JSON.stringify(label)?.slice(0, 90));

test("จำนวนเงินเป็นตัวอักษรอ่านถูกตามหลักภาษาไทย", () => {
  for (const [value, text] of [
    [0, "ศูนย์บาทถ้วน"], [1, "หนึ่งบาทถ้วน"], [11, "สิบเอ็ดบาทถ้วน"], [21, "ยี่สิบเอ็ดบาทถ้วน"], [101, "หนึ่งร้อยเอ็ดบาทถ้วน"], [2600, "สองพันหกร้อยบาทถ้วน"],
    [23000, "สองหมื่นสามพันบาทถ้วน"], [1_000_000, "หนึ่งล้านบาทถ้วน"], [1234.5, "หนึ่งพันสองร้อยสามสิบสี่บาทห้าสิบสตางค์"], [0.25, "ยี่สิบห้าสตางค์"],
  ] as const) assert.equal(bahtToText(value), text, String(value));
});

test("รวมเงินไม่คลาดทศนิยม และ VAT ทุกงวดรวมกันได้เท่าทั้งใบพอดี", () => {
  assert.equal(amount.sumBaht([0.1, 0.2] as never), 0.3);
  assert.equal(amount.linesTotal([{ quantity: 3, unitPrice: 0.1 }, { quantity: 1.5, unitPrice: 199.99 }]), 300.29);
  const vat = amount.vatOfPayment as unknown as (vat: number, total: number, before: number, after: number) => number;
  for (const [tax, total] of [[70, 1070], [7, 107], [0.07, 1.07], [1234.56, 18870.99]]) {
    const third = Math.floor((total * 100) / 3) / 100;
    const steps = [0, third, amount.sumBaht([third, third] as never), total];
    const parts = steps.slice(1).map((after, index) => vat(tax, total, steps[index], after));
    assert.equal(amount.sumBaht(parts as never), tax, String(total));
  }
  assert.equal(vat(0, 100, 0, 100), 0);
});

test("ข้อมูลเงินที่ผิดถูกปฏิเสธก่อนถึง DB", () => {
  const pay = { invoice_id: invoiceId, amount: 100, paid_at: thaiDay() };
  assert.equal(payload.parsePayment(pay).amount, 100);
  for (const change of [{ amount: 0 }, { amount: -5 }, { amount: "abc" }, { amount: 1.005 }, { amount: 1e10 }, { amount: null }, { paid_at: "2026-02-30" }, { paid_at: shiftDay(thaiDay(), 1) }, { paid_at: "" }, { invoice_id: "1" }, { id: "x" }]) throws(() => payload.parsePayment({ ...pay, ...change }), change);
  const entry = { type: "expense", amount: 107, transaction_date: thaiDay(), category_slug: "x", description: "ค่าโฮสต์" };
  assert.equal(payload.parseEntry(entry).vat_amount, 0);
  for (const change of [{ type: "transfer" }, { vat_amount: 108 }, { description: "  " }, { category_slug: "" }, { slip_url: "javascript:alert(1)" }]) throws(() => payload.parseEntry({ ...entry, ...change }), change);
  throws(() => payload.parsePayout({ payee_id: "", amount: 1, description: "x", paid_at: thaiDay() }), "ไม่มีผู้รับ");
});

test("ยอดเอกสารคิดจากรายการที่ server ไม่เชื่อยอดจากหน้าจอ", () => {
  const values = payload.parseInvoice({ client_id: client, title: "งวด 1", total_amount: 1, amount_in_words: "ปลอม", vat_amount: 70, line_items: [{ description: "ก", quantity: 2, unit: "งวด", unitPrice: 500 }] });
  assert.equal(values.total_amount, 1070);
  assert.equal(values.amount_in_words, "หนึ่งพันเจ็ดสิบบาทถ้วน");
  for (const bad of [{ title: "x" }, { title: "x", client_id: client, status: "paid" }, { title: "x", client_id: client, status: "partial" }, { title: "x", client_id: client, line_items: [{ quantity: -1, unitPrice: 5 }] }, { title: "", client_id: client }]) throws(() => payload.parseInvoice(bad), bad);
  assert.equal(payload.parseInvoice({ title: "ใบเสนอราคา", document_type: "quotation" }).client_id, null);
  assert.deepEqual(Object.keys(payload.parseInvoiceChanges({ status: "sent" })), ["status"]);
});

const billed = (extra: Row = {}) => ({ id: invoiceId, title: "งวด 1", status: "sent", document_type: "invoice", client_id: client, total: 1070, vat: 70, total_amount: 1070, ...extra });
/** ใบแจ้งหนี้ใบเดียวที่จำเงินที่รับไปแล้วได้ */
function payments(invoice: Row, already = 0, role = "accounting") {
  const saved = new Map<string, Row>();
  const paid = () => already + [...saved.values()].reduce((sum, row) => sum + Number(row.amount), 0);
  const made = api("neon/invoices/payments", ({ sql, params }) => {
    if (sql.includes("FROM public.invoices WHERE")) return [{ ...invoice }];
    if (sql.includes("sum(amount)")) return [{ paid: paid() }];
    if (sql.includes("SELECT * FROM public.invoice_payments")) return saved.has(params[0] as string) ? [saved.get(params[0] as string)!] : [];
    if (sql.includes("INSERT INTO public.invoice_payments")) { const row = { id: params[0], invoice_id: params[1], amount: params[2], paid_at: params[3] }; saved.set(params[0] as string, row); return [row]; }
    if (sql.includes("UPDATE public.invoices")) { invoice.status = params[1]; return [{ ...invoice }]; }
  }, role);
  const pay = (body: Row = {}) => made.send("POST", { id: formId, invoice_id: invoiceId, amount: 1070, paid_at: thaiDay(), ...body });
  return { ...made, pay };
}

test("รับเงิน: งวดชำระ สถานะ บัญชี และประวัติ อยู่ใน transaction เดียว ทุกบทบาทที่รับเงินได้", async () => {
  for (const role of ["admin", "accounting", "pm", "sale"]) {
    const { pay, calls, find } = payments(billed(), 0, role);
    const { status, body } = await pay();
    assert.equal(status, 201, role);
    assert.equal(body.status, "paid", role);
    assert.ok(calls.every((call) => call.inside), role);
    assert.match(calls[0].sql, /FOR UPDATE/);
    const [ledger] = find("INSERT INTO public.accounting_transactions");
    assert.deepEqual([ledger.params[1], ledger.params[2], ledger.params[8], ledger.params[9], ledger.params[10]], ["income", 1070, "invoice_payment", formId, 70], role);
    assert.equal(find("INSERT INTO public.activity_logs").length, 1, role);
  }
  assert.equal((await payments(billed(), 0, "backend").pay()).status, 403);
});

test("กดรับเงินซ้ำได้รายการเดิม ไม่รับซ้ำและไม่ลงบัญชีซ้ำ", async () => {
  const { pay, find } = payments(billed());
  assert.equal((await pay({ amount: 500 })).status, 201);
  assert.equal((await pay({ amount: 500 })).status, 200);
  assert.equal(find("INSERT INTO public.invoice_payments").length, 1);
  assert.equal(find("INSERT INTO public.accounting_transactions").length, 1);
  // รหัสเดิมแต่ยอดใหม่ ต้องไม่เงียบว่าสำเร็จ
  assert.equal((await pay({ amount: 200 })).status, 409);
});

test("รับเกินยอด ใบที่จ่ายครบ และเอกสารอื่นถูกปฏิเสธ", async () => {
  const over = payments(billed({ status: "partial" }), 1000);
  const refused = await over.pay({ amount: 70.01 });
  assert.equal(refused.status, 409);
  assert.match(String(refused.body.error), /70/);
  assert.equal(over.find("INSERT").length, 0);
  assert.equal((await over.pay({ amount: 70 })).body.status, "paid");
  assert.equal(over.find("INSERT INTO public.accounting_transactions")[0].params[10], 4.58, "งวดสุดท้ายลง VAT เฉพาะส่วนที่เหลือ");
  assert.equal((await payments(billed({ status: "paid" })).pay()).status, 409);
  for (const document_type of ["receipt", "quotation", "proposal", "agreement"]) assert.equal((await payments(billed({ document_type })).pay()).status, 400, document_type);
  assert.equal((await payments(billed()).pay({ amount: 100 })).body.status, "partial");
});

test("แก้หรือลบเอกสารที่รับเงินแล้วต้องไม่ทำให้เงินหาย", async () => {
  const at = "2026-12-27T03:00:00.000Z";
  const doc = (current: Row, paid: number, extra: (call: Call) => Row[] | undefined = () => undefined) => api("neon/invoices", (call) => extra(call) ?? (call.sql.includes("sum(amount)") ? [{ paid }] : call.sql.includes("document_meta->>") ? [] : call.sql.includes("INTO public.activity_logs") ? [] : [{ updated_at: at, ...current }]));
  const edit = (current: Row, paid: number, body: Row) => doc(current, paid).send("PATCH", { id: invoiceId, ...body });
  const line = (unitPrice: number) => ({ vat_amount: 0, line_items: [{ description: "ก", quantity: 1, unit: "งวด", unitPrice }] });
  assert.equal((await edit(billed(), 500, line(499))).status, 409);
  // ใบเก่าที่เคยรับเกินยอด ยังแก้หมายเหตุได้
  assert.equal((await edit(billed({ status: "paid" }), 2000, { notes: "ก" })).status, 200);
  assert.equal((await edit(billed({ status: "paid" }), 0, { document_type: "quotation", status: "paid" })).status, 409);
  assert.equal((await edit(billed({ document_type: "quotation", status: "paid" }), 0, { document_type: "invoice" })).status, 409);
  assert.equal((await edit(billed(), 0, { total_amount: 5 })).status, 400, "ส่งยอดมาไม่ครบ");
  assert.equal((await edit(billed(), 0, { status: "paid" })).status, 400);
  assert.equal((await edit(billed(), 500, { document_type: "quotation" })).status, 409);
  assert.equal((await edit(billed(), 0, { title: "ใหม่", expected_updated_at: "2026-12-26T00:00:00Z" })).status, 409);
  const lowered = doc(billed(), 500);
  assert.equal((await lowered.send("PATCH", { id: invoiceId, ...line(500), expected_updated_at: at })).status, 200);
  assert.ok(lowered.find("UPDATE public.invoices")[0].params.includes("paid"), "ลดยอดเหลือเท่าที่รับแล้ว ต้องเป็นจ่ายครบ");

  // แก้ VAT กับลูกค้าหลังรับเงิน บัญชีของงวดที่รับแล้วต้องตาม
  const moved = doc(billed(), 535, ({ sql }) => (sql.includes("SELECT id, amount") ? [{ id: "p1", amount: 535 }] : undefined));
  assert.equal((await moved.send("PATCH", { id: invoiceId, vat_amount: 0, line_items: [{ description: "ก", quantity: 1, unit: "", unitPrice: 1070 }], client_id: me })).status, 200);
  assert.deepEqual(moved.find("UPDATE public.accounting_transactions").map((call) => [call.params[0], call.params[1], call.inside]), [["p1", 0, true]]);
  const issued = ({ sql }: Call) => (sql.includes("document_meta->>") ? [{ id: "r", doc_number: "RC-1" }] : undefined);
  assert.equal((await doc(billed({ status: "paid" }), 1070, issued).send("PATCH", { id: invoiceId, client_id: me })).status, 409);
  assert.equal((await doc(billed({ status: "paid" }), 1070, issued).send("PATCH", { id: invoiceId, notes: "ก" })).status, 200);

  const remove = async (paid: number, receipt?: Row) => {
    const made = doc(billed(), paid, ({ sql }) => (sql.includes("document_meta->>") && receipt ? [receipt] : undefined));
    return { status: (await made.send("DELETE", { id: invoiceId })).status, deleted: made.find("DELETE FROM public.invoices").length };
  };
  assert.deepEqual(await remove(1), { status: 409, deleted: 0 });
  assert.deepEqual(await remove(0, { id: "r", doc_number: "RC-1" }), { status: 409, deleted: 0 });
  assert.deepEqual(await remove(0), { status: 200, deleted: 1 });
});

test("ลองบันทึกเอกสารใหม่หลังแก้ฟอร์ม ต้องไม่บอกว่าสำเร็จทั้งที่ใบเป็นของเดิม", async () => {
  const sent = { id: formId, title: "งวด 1", client_id: client, status: "sent", vat_amount: 0, line_items: [{ description: "ก", quantity: 1, unit: "งวด", unitPrice: 500 }] };
  const saved = { id: formId, title: "งวด 1", client_id: client, status: "sent", document_type: "invoice", total_amount: "500.00", vat_amount: "0.00", due_date: null, notes: null, line_items: [{ unit: "งวด", quantity: 1, unitPrice: 500, description: "ก" }] };
  const create = async (body: Row) => (await api("neon/invoices", ({ sql }) => (sql.includes("INSERT INTO public.invoices") ? [] : sql.includes("created_by = $2") ? [saved] : undefined)).send("POST", body)).status;
  assert.equal(await create(sent), 200);
  assert.equal(await create({ ...sent, line_items: [{ ...sent.line_items[0], unitPrice: 600 }] }), 409);
  assert.equal(await create({ ...sent, line_items: [{ ...sent.line_items[0], description: "ข" }] }), 409);
});

test("ลงบัญชีย้อนหลังกู้แถวที่เคยลบแทนการสร้างซ้ำ", async () => {
  const payment = { id: "p1", invoice_id: invoiceId, amount: 1070, paid_at: "2026-12-01", note: null, title: "งวด 1", client_id: client, total: 1070, vat: 70, before: 0 };
  const made = api("neon/accounting", ({ sql }) => (sql.startsWith("SELECT p.id") ? [payment] : sql.includes("UPDATE public.accounting_transactions") ? [ledgerRow()] : undefined));
  const { body } = await made.send("POST", { resource: "post-missing" });
  assert.equal(body.posted, 1);
  assert.match(made.find("SELECT p.id")[0].sql, /a\.deleted_at IS NULL/);
  assert.match(made.find("UPDATE public.accounting_transactions")[0].sql, /deleted_at = NULL/);
});

test("ใบเสร็จออกได้ใบเดียวและต้องรับเงินครบก่อน", async () => {
  const create = async (source: Row | null, receipt?: Row) => (await api("neon/invoices", ({ sql }) => {
    if (sql.includes("document_meta->>")) return receipt ? [receipt] : [];
    if (sql.includes("SELECT status, document_type")) return source ? [source] : [];
    if (sql.includes("INSERT INTO public.invoices")) return [{ id: formId, title: "ใบเสร็จ" }];
  }).send("POST", { id: formId, title: "ใบเสร็จ", document_type: "receipt", status: "paid", document_meta: { source_invoice_id: invoiceId } })).status;
  assert.equal(await create({ status: "paid", document_type: "invoice" }), 201);
  assert.equal(await create({ status: "partial", document_type: "invoice" }), 409);
  assert.equal(await create({ status: "paid", document_type: "invoice" }, { id: "r" }), 409);
  assert.equal(await create(null), 404);
});

const ledgerRow = (extra: Row = {}) => ({ id: formId, type: "expense", amount: "100.00", transaction_date: "2026-12-01", description: "ค่าโฮสต์", source_type: null, source_id: null, updated_at: "2026-12-01T00:00:00.000Z", ...extra });

test("โอนให้ทีม กองกลาง และรายการอื่น ลงบัญชีพร้อมกัน และเลือกที่มาเองไม่ได้", async () => {
  const day = thaiDay();
  const cases: [string, Row, string | null][] = [
    ["payout", { payee_id: client, amount: 50, description: "ค่าออกแบบ", paid_at: day }, "team_payout"],
    ["fund", { contributor_id: client, amount: 50, paid_at: day }, "team_fund_contribution"],
    ["transaction", { type: "income", amount: 50, transaction_date: day, category_slug: "other_income", description: "ดอกเบี้ย", source_type: "invoice_payment", source_id: invoiceId }, null],
  ];
  for (const [resource, data, source] of cases) {
    const made = api("neon/accounting", ({ sql }) => (sql.startsWith("INSERT") && sql.includes("RETURNING") ? [ledgerRow()] : undefined));
    assert.equal((await made.send("POST", { resource, data: { id: formId, ...data } })).status, 201, resource);
    assert.equal(made.find("INSERT INTO public.accounting_transactions")[0].params[8], source, resource);
    assert.ok(made.calls.every((call) => call.inside), resource);
    assert.equal((await api("neon/accounting", () => [], "pm").send("POST", { resource, data })).status, 403, resource);
  }
  const again = api("neon/accounting", ({ sql }) => (sql.includes("INSERT INTO public.team_payouts") ? [] : sql.includes("SELECT * FROM public.team_payouts") ? [{ id: formId, payee_id: client, amount: "50.00", paid_at: day, description: "ค่าออกแบบ" }] : undefined));
  assert.equal((await again.send("POST", { resource: "payout", data: { id: formId, payee_id: client, amount: 50, description: "ค่าออกแบบ", paid_at: day } })).status, 200);
  assert.equal(again.find("INSERT INTO public.accounting_transactions").length, 0);
});

test("รายการที่มาจากการรับหรือโอน แก้ยอดไม่ได้ แต่แนบหลักฐานเพิ่มได้", async () => {
  const data = { type: "expense", amount: 100, transaction_date: "2026-12-01", category_slug: "x", description: "ชื่อใหม่", notes: "ใบที่ 2" };
  const edit = async (current: Row, change: Row) => {
    const made = api("neon/accounting", ({ sql }) => (sql.includes("accounting_transactions") ? [ledgerRow(current)] : undefined));
    const { status } = await made.send("PATCH", { id: formId, data: { ...data, ...change } });
    return { status, sql: made.find("UPDATE public.accounting_transactions")[0]?.sql ?? "" };
  };
  const locked = { source_type: "team_payout", source_id: invoiceId };
  for (const change of [{ amount: 90 }, { transaction_date: "2026-12-02" }, { type: "income" }]) assert.equal((await edit(locked, change)).status, 409, JSON.stringify(change));
  const kept = await edit(locked, {});
  assert.equal(kept.status, 200);
  assert.doesNotMatch(kept.sql, /amount|description|category_id/);
  assert.match((await edit({}, { amount: 90 })).sql, /amount/);
});

test("ยกเลิกรายการแล้วต้นทางถอยตาม และใบแจ้งหนี้กลับมาค้างรับ", async () => {
  const cancel = async (source_type: string | null, extra: (call: Call) => Row[] | undefined = () => undefined) => {
    const made = api("neon/accounting", (call) => extra(call) ?? (call.sql.includes("UPDATE public.accounting_transactions") ? [ledgerRow({ source_type, source_id: invoiceId })] : call.sql.includes("FROM public.invoices i") ? [{ id: invoiceId, title: "งวด 1", total: 100 }] : call.sql.includes("sum(amount)") ? [{ paid: 0 }] : call.sql.includes("document_meta->>") ? [] : undefined));
    return { status: (await made.send("DELETE", { id: formId })).status, ...made };
  };
  const paid = await cancel("invoice_payment");
  assert.equal(paid.status, 200);
  assert.equal(paid.find("DELETE FROM public.invoice_payments").length, 1);
  assert.equal(paid.find("UPDATE public.invoices")[0].params[1], "sent");
  assert.equal((await cancel("invoice_payment", ({ sql }) => (sql.includes("document_meta->>") ? [{ id: "r" }] : undefined))).status, 409);
  assert.equal((await cancel("team_payout")).find("DELETE FROM public.team_payouts").length, 1);
  assert.equal((await cancel("team_fund_contribution")).find("DELETE FROM public.team_fund_contributions").length, 1);
  assert.equal((await cancel(null)).find("DELETE").length, 0);
});

test("ค้างรับนับเฉพาะใบแจ้งหนี้ที่ส่งแล้ว เลยกำหนดนานสุดอยู่บน", () => {
  const today = "2026-12-27";
  const make = (id: string, extra: Row = {}) => ({ id, title: id, status: "sent", document_type: "invoice", total_amount: 100, due_date: null, payments: [], ...extra });
  const list = [
    make("ไม่มีกำหนด"), make("ยังไม่ถึง", { due_date: "2026-12-30" }), make("เลย 2", { due_date: "2026-12-25" }), make("เลย 12", { due_date: "2026-12-15", status: "partial", payments: [{ amount: 30.1 }] }),
    make("ร่าง", { status: "draft" }), make("จ่ายแล้ว", { status: "paid" }), make("เสนอราคา", { document_type: "quotation" }), make("ใบเสร็จ", { document_type: "receipt" }), make("ใบเก่า", { document_type: null, due_date: today }),
  ];
  const summary = view.owedSummary(list, today);
  assert.deepEqual(summary.owed.map((row: { invoice: Row; late: number | null }) => [row.invoice.id, row.late]), [["เลย 12", 12], ["เลย 2", 2], ["ใบเก่า", 0], ["ยังไม่ถึง", -3], ["ไม่มีกำหนด", null]]);
  assert.deepEqual([summary.total, summary.lateCount, summary.lateTotal, summary.drafts.length], [469.9, 2, 169.9, 1]);
  assert.equal(finance.computeOutstandingReceivables(list), 469.9);
});

test("สรุปบัญชีแยก VAT ขายกับซื้อ และเลือกเดือนย้อนหลังได้", () => {
  const entries = [
    { id: "1", type: "income", amount: 107.1, vat_amount: 7, transaction_date: "2026-12-01", category: { slug: "team_fund" } },
    { id: "2", type: "expense", amount: 50.2, vat_amount: 3.5, transaction_date: "2026-12-01" },
    { id: "3", type: "income", amount: 9, vat_amount: 0, transaction_date: "2026-11-30" },
    { id: "4", type: "income", amount: 999, vat_amount: 0, transaction_date: "2026-12-02", deleted_at: "x" },
  ];
  const december = entries.filter((entry) => view.inPeriod(entry.transaction_date, "2026-12"));
  assert.deepEqual(finance.summarizeAccounting(december), { income: 107.1, expense: 50.2, net: 56.9, fund: 107.1, vatIn: 7, vatOut: 3.5 });
  assert.deepEqual(view.periodOptions(entries.map((entry) => entry.transaction_date), "2027-01-05"), { months: ["2027-01", "2026-12", "2026-11"], years: ["2027", "2026"] });
  assert.equal(view.periodLabel("2026-12"), "ธันวาคม 2569");
  assert.equal(view.periodLabel("2026"), "ปี 2569");
  assert.deepEqual(view.byDay(entries).map((group: Row) => [group.day, group.net]), [["2026-12-02", 999], ["2026-12-01", 56.9], ["2026-11-30", 9]]);
});

test("เอกสารเก่าที่ไม่มีรายการ เปิดแก้แล้วยอดเท่าเดิม และแผ่นเอกสารรวม VAT", () => {
  const form = documentForm.invoiceToForm({ title: "งวด 1", total_amount: 1070, vat_amount: 70, line_items: null, status: "sent" });
  assert.equal(documentForm.formTotal(form), 1070);
  assert.equal(documentForm.previewOf(form).total_amount, 1070);
  assert.equal(documentForm.previewOf(form).amount_in_words, "หนึ่งพันเจ็ดสิบบาทถ้วน");
  assert.equal("total_amount" in documentForm.documentPayload(form), false);
});

test("อายุหนี้แบ่งช่วงไม่ซ้อนไม่ตก และยอดรวมทุกช่วงเท่ายอดค้างทั้งหมด", () => {
  const rows = [null, -3, 0, 1, 30, 31, 60, 61, 400].map((late, index) => ({ late, left: index + 0.1 }));
  const ages = view.owedAges(rows) as { count: number; total: number; late: boolean }[];
  assert.deepEqual(ages.map((age) => age.count), [3, 2, 2, 2]);
  assert.deepEqual(ages.map((age) => age.late), [false, true, true, true]);
  assert.equal(amount.sumBaht(ages.map((age) => age.total) as never), amount.sumBaht(rows.map((row) => row.left) as never));
});

test("กราฟรายเดือนมีครบทุกเดือนข้ามปี ไม่นับรายการที่ยกเลิก และรวมเงินไม่คลาดทศนิยม", () => {
  const row = (type: string, value: number, day: string, deleted_at: string | null = null) => ({ type, amount: value, transaction_date: day, deleted_at });
  const flow = view.monthlyFlow([
    row("income", 0.1, "2026-02-28"), row("income", 0.2, "2026-02-01"), row("expense", 50, "2026-02-10"),
    row("income", 999, "2026-02-10", "2026-02-11T00:00:00Z"), row("income", 7, "2025-09-30"), row("income", 5, "2025-08-31"), row("income", 5, "2026-03-01"),
  ], "2026-02");
  assert.deepEqual(flow.map((item: Row) => item.month), ["2025-09", "2025-10", "2025-11", "2025-12", "2026-01", "2026-02"]);
  assert.deepEqual(flow[0], { month: "2025-09", income: 7, expense: 0 });
  assert.deepEqual(flow[5], { month: "2026-02", income: 0.3, expense: 50 });
});

test("ขอบบนของกราฟเป็นเลขกลมและไม่ต่ำกว่าแท่งที่สูงสุด", () => {
  for (const [value, top] of [[0, 0], [1, 1], [199, 200], [200, 200], [201, 400], [4100, 5000], [5001, 10000], [1_000_000, 1_000_000]]) assert.equal(view.axisTop(value), top, String(value));
});

test("หมวดเรียงจากมากไปน้อย รวมหมวดท้ายๆ แต่ยอดรวมไม่หาย", () => {
  const rows = Array.from({ length: 9 }, (_, index) => ({ type: "expense", amount: (index + 1) * 10, transaction_date: "2026-01-01", category: index ? { name: `หมวด ${index}` } : null, deleted_at: null }));
  const totals = view.categoryTotals([...rows, { ...rows[8], type: "income" }, { ...rows[8], deleted_at: "x" }], "expense") as { name: string; total: number }[];
  assert.deepEqual(totals.map((item) => item.total), [90, 80, 70, 60, 50, 40, 60]);
  assert.equal(totals.at(-1)!.name, "อีก 3 หมวด");
  assert.equal((view.categoryTotals(rows.slice(0, 7), "expense") as Row[]).at(-1)!.name, "ไม่ระบุหมวด", "เหลือหมวดเดียวไม่ต้องรวมเป็นอื่นๆ");
});
