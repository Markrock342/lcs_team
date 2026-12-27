import { sumBaht } from "@/lib/finance/amount";
import { inPeriod, leftOf, type Billed } from "@/lib/finance/view";
import { thaiDay } from "@/lib/thai-date";
import type { AccountingCategory, AccountingTransaction } from "./extras-types";

export type FinanceEntryType = "income" | "expense";

export type FinanceEntry = {
  id: string;
  type: FinanceEntryType;
  amount: number;
  date: string;
  title: string;
  subtitle: string;
  detail?: string;
  slip_url?: string | null;
  link?: string;
};

export type AccountingSummary = {
  income: number;
  expense: number;
  net: number;
  fund: number;
  /** VAT ที่เก็บจากลูกค้า */
  vatIn: number;
  /** VAT ที่จ่ายไปกับค่าใช้จ่าย */
  vatOut: number;
};

export const DEFAULT_INCOME_CATEGORY = "other_income";
export const DEFAULT_EXPENSE_CATEGORY = "other_expense";
export const FUND_CATEGORY = "team_fund";

function personOrClientLabel(t: AccountingTransaction): string {
  if (t.client?.name) return t.client.name;
  if (t.member?.display_name) return t.member.display_name;
  return t.type === "income" ? "รายรับ" : "รายจ่าย";
}

export function accountingTransactionToEntry(
  t: AccountingTransaction
): FinanceEntry {
  const category = t.category?.name ?? (t.type === "income" ? "รายรับ" : "รายจ่าย");
  return {
    id: `ledger-${t.id}`,
    type: t.type,
    amount: t.amount,
    date: t.transaction_date,
    title: t.description,
    subtitle: `${category} · ${personOrClientLabel(t)}`,
    detail: t.notes ?? undefined,
    slip_url: t.slip_url,
    link: "/finance?tab=ledger",
  };
}

export function activeAccountingTransactions(
  transactions: AccountingTransaction[]
) {
  return transactions.filter((t) => !t.deleted_at);
}

export function summarizeAccounting(
  transactions: AccountingTransaction[]
): AccountingSummary {
  const active = activeAccountingTransactions(transactions);
  const income = active.filter((t) => t.type === "income");
  const expense = active.filter((t) => t.type === "expense");
  const amounts = (rows: AccountingTransaction[]) => sumBaht(rows.map((t) => t.amount));
  const vat = (rows: AccountingTransaction[]) => sumBaht(rows.map((t) => t.vat_amount ?? 0));
  return {
    income: amounts(income),
    expense: amounts(expense),
    net: sumBaht([amounts(income), -amounts(expense)]),
    fund: sumBaht(active.filter((t) => t.category?.slug === FUND_CATEGORY).map((t) => (t.type === "income" ? t.amount : -t.amount))),
    vatIn: vat(income),
    vatOut: vat(expense),
  };
}

/** ยอดที่ลูกค้าค้างจ่าย นับเฉพาะใบแจ้งหนี้ที่ส่งแล้วและยังจ่ายไม่ครบ */
export function computeOutstandingReceivables(invoices: Billed[]) {
  return sumBaht(invoices.filter((invoice) => invoice.status !== "draft").map(leftOf));
}

export function categoriesByType(
  categories: AccountingCategory[],
  type: FinanceEntryType
): AccountingCategory[] {
  return categories
    .filter((c) => c.type === type)
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
}

/** month = เดือนนี้ · year = ปีนี้ ตามเวลาไทย */
export function filterAccountingByPeriod(
  transactions: AccountingTransaction[],
  period: string
) {
  const length = { month: 7, year: 4 }[period];
  const active = activeAccountingTransactions(transactions);
  return length ? active.filter((t) => inPeriod(t.transaction_date, thaiDay().slice(0, length))) : active;
}
