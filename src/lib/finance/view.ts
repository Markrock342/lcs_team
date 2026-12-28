import type { AccountingTransaction, Invoice } from "@/lib/extras-types";
import { dayDiff } from "@/lib/thai-date";
import { sumBaht, toBaht, toSatang } from "./amount";

export type OwedRow = {
  invoice: Invoice;
  paid: number;
  left: number;
  /** จำนวนวันที่เลยกำหนด · 0 = ครบกำหนดวันนี้ · ติดลบ = ยังไม่ถึง · null = ไม่มีวันครบกำหนด */
  late: number | null;
};

export type Billed = { document_type?: string | null; status: string; total_amount: number; payments?: { amount: number }[] | null };
export const paidOf = (invoice: Pick<Billed, "payments">) => sumBaht((invoice.payments ?? []).map((payment) => payment.amount));
export const isInvoice = (invoice: Pick<Billed, "document_type">) => (invoice.document_type ?? "invoice") === "invoice";

/** ยอดที่ลูกค้ายังต้องจ่าย ใบที่จ่ายครบแล้วหรือไม่ใช่ใบแจ้งหนี้เป็น 0 */
export function leftOf(invoice: Billed) {
  if (!isInvoice(invoice) || invoice.status === "paid") return 0;
  return toBaht(Math.max(toSatang(invoice.total_amount) - toSatang(paidOf(invoice)), 0));
}

/** ใครค้างจ่ายเท่าไร เลยกำหนดนานสุดอยู่บน · ร่างยังไม่ส่งให้ลูกค้า จึงแยกออกและไม่นับยอด */
export function owedSummary(invoices: Invoice[], today: string) {
  const rows = invoices
    .filter((invoice) => leftOf(invoice) > 0)
    .map((invoice): OwedRow => ({
      invoice,
      paid: paidOf(invoice),
      left: leftOf(invoice),
      late: invoice.due_date ? dayDiff(invoice.due_date.slice(0, 10), today) : null,
    }));
  const owed = rows
    .filter((row) => row.invoice.status !== "draft")
    .sort((a, b) => (b.late ?? -Infinity) - (a.late ?? -Infinity) || b.left - a.left);
  const late = owed.filter((row) => (row.late ?? 0) > 0);
  return {
    owed,
    drafts: rows.filter((row) => row.invoice.status === "draft"),
    total: sumBaht(owed.map((row) => row.left)),
    lateCount: late.length,
    lateTotal: sumBaht(late.map((row) => row.left)),
  };
}

/* ---------- ช่วงเวลา: "all" · "2026" · "2026-12" ---------- */

export const inPeriod = (day: string, period: string) => period === "all" || day.startsWith(period);

const MONTH = new Intl.DateTimeFormat("th-TH", { timeZone: "UTC", month: "long", year: "numeric" });
const YEAR = new Intl.DateTimeFormat("th-TH", { timeZone: "UTC", year: "numeric" });

export function periodLabel(period: string) {
  if (period === "all") return "ทั้งหมด";
  return period.length === 4 ? `ปี ${YEAR.format(new Date(`${period}-01-01T00:00:00Z`)).replace(/\D/g, "")}` : MONTH.format(new Date(`${period}-01T00:00:00Z`));
}

/** เดือนและปีที่มีรายการ รวมเดือนนี้เสมอ ใหม่สุดอยู่บน */
export function periodOptions(days: string[], today: string) {
  const months = new Set([today.slice(0, 7), ...days.map((day) => day.slice(0, 7))]);
  const years = new Set([...months].map((month) => month.slice(0, 4)));
  return { months: [...months].sort().reverse(), years: [...years].sort().reverse() };
}

export function byDay(transactions: AccountingTransaction[]) {
  const days = new Map<string, AccountingTransaction[]>();
  for (const entry of [...transactions].sort((a, b) => b.transaction_date.localeCompare(a.transaction_date))) {
    const day = entry.transaction_date.slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), entry]);
  }
  return [...days].map(([day, entries]) => ({ day, entries, net: sumBaht(entries.map((entry) => (entry.type === "income" ? entry.amount : -entry.amount))) }));
}

/* ---------- สรุปเพื่อแสดงผล คิดจากรายการเดิม ไม่เก็บยอดใหม่ ---------- */

/** อายุหนี้: ยังไม่ถึงกำหนด แล้วไล่ตามจำนวนวันที่เลย */
export function owedAges(rows: Pick<OwedRow, "late" | "left">[]) {
  const ages: { label: string; late: boolean; fits: (late: number) => boolean }[] = [
    { label: "ยังไม่เลยกำหนด", late: false, fits: (late) => late <= 0 },
    { label: "เลย 1–30 วัน", late: true, fits: (late) => late > 0 && late <= 30 },
    { label: "เลย 31–60 วัน", late: true, fits: (late) => late > 30 && late <= 60 },
    { label: "เลยเกิน 60 วัน", late: true, fits: (late) => late > 60 },
  ];
  return ages.map(({ label, late, fits }) => {
    const found = rows.filter((row) => fits(row.late ?? 0));
    return { label, late, count: found.length, total: sumBaht(found.map((row) => row.left)) };
  });
}

type Booked = Pick<AccountingTransaction, "type" | "amount" | "transaction_date" | "category" | "deleted_at">;
const sumOf = (rows: Booked[], type: string) => sumBaht(rows.filter((row) => row.type === type).map((row) => row.amount));

/** เงินเข้าและออกของแต่ละเดือน เดือนที่ไม่มีรายการยังอยู่ในแกน */
export function monthlyFlow(transactions: Booked[], lastMonth: string, count = 6) {
  const [year, month] = lastMonth.split("-").map(Number);
  return Array.from({ length: count }, (_, index) => {
    const key = new Date(Date.UTC(year, month - count + index, 1)).toISOString().slice(0, 7);
    const rows = transactions.filter((row) => !row.deleted_at && row.transaction_date.startsWith(key));
    return { month: key, income: sumOf(rows, "income"), expense: sumOf(rows, "expense") };
  });
}

/** ขอบบนของแกนที่เป็นเลขกลม และไม่ต่ำกว่าค่าสูงสุด */
export function axisTop(value: number) {
  if (value <= 0) return 0;
  const unit = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 4, 5, 10].map((step) => step * unit).find((top) => top >= value) ?? 10 * unit;
}

/** หมวดที่ใช้เงินมากสุดก่อน ที่เหลือรวมเป็นอื่นๆ */
export function categoryTotals(transactions: Booked[], type: "income" | "expense", shown = 6) {
  const totals = new Map<string, number[]>();
  for (const row of transactions) {
    if (row.deleted_at || row.type !== type) continue;
    const name = row.category?.name ?? "ไม่ระบุหมวด";
    totals.set(name, [...(totals.get(name) ?? []), row.amount]);
  }
  const all = [...totals].map(([name, amounts]) => ({ name, total: sumBaht(amounts) })).sort((a, b) => b.total - a.total);
  const rest = all.slice(shown);
  return rest.length > 1 ? [...all.slice(0, shown), { name: `อีก ${rest.length} หมวด`, total: sumBaht(rest.map((row) => row.total)) }] : all;
}
