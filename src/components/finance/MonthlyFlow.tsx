"use client";

import { axisTop, monthlyFlow, periodLabel } from "@/lib/finance/view";
import { formatBaht } from "@/lib/money";

const SHORT = new Intl.DateTimeFormat("th-TH", { timeZone: "UTC", month: "short" });
const COMPACT = new Intl.NumberFormat("th-TH", { notation: "compact", maximumFractionDigits: 1 });
const PLOT = 160;

function Key({ tone, children }: { tone: string; children: React.ReactNode }) {
  return <span className="inline-flex items-center gap-1.5"><span aria-hidden className={`size-2.5 rounded-full ${tone}`} />{children}</span>;
}

/** เงินเข้าเทียบเงินออก 6 เดือน กดแท่งเพื่อดูรายการของเดือนนั้น */
export function MonthlyFlow({ months, period, onPick }: { months: ReturnType<typeof monthlyFlow>; period: string; onPick: (month: string) => void }) {
  const top = axisTop(Math.max(...months.map((row) => Math.max(row.income, row.expense))));
  const height = (value: number) => (top && value ? Math.max(3, (value / top) * PLOT) : 0);
  return (
    <figure className="min-w-0">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="font-semibold">เงินเข้าและออก 6 เดือน</span>
        <span className="flex gap-4 text-sm text-muted"><Key tone="bg-(--money-in)">เงินเข้า</Key><Key tone="bg-(--money-out)">เงินออก</Key></span>
      </figcaption>
      <div className="mt-4 flex gap-2">
        <div aria-hidden className="relative w-12 shrink-0 text-right text-xs tabular-nums text-muted" style={{ height: PLOT }}>
          {top > 0 && [1, 0.5, 0].map((part) => <span key={part} className="absolute right-0 -translate-y-1/2" style={{ top: PLOT * (1 - part) }}>{COMPACT.format(top * part)}</span>)}
        </div>
        <ul className="relative grid min-w-0 flex-1 grid-cols-6">
          <li aria-hidden role="presentation" className="pointer-events-none absolute inset-x-0 top-0 flex flex-col justify-between" style={{ height: PLOT }}><span className="border-t border-border" /><span className="border-t border-border" /><span className="border-t border-control" /></li>
          {months.map(({ month, income, expense }, index) => (
            <li key={month} className="group relative min-w-0">
              <button type="button" onClick={() => onPick(month)} aria-pressed={period === month} aria-label={`${periodLabel(month)} เงินเข้า ${formatBaht(income)} เงินออก ${formatBaht(expense)}`} className="relative flex w-full flex-col items-center rounded-lg pb-1 focus-visible:-outline-offset-2">
                <span aria-hidden className="flex w-full items-end justify-center gap-0.5 rounded-t-lg px-1 group-hover:bg-ink-soft" style={{ height: PLOT }}>
                  <span className="w-full max-w-6 rounded-t bg-(--money-in)" style={{ height: height(income) }} />
                  <span className="w-full max-w-6 rounded-t bg-(--money-out)" style={{ height: height(expense) }} />
                </span>
                <span aria-hidden className={`mt-1 flex min-h-7 items-center rounded-lg px-2 text-sm ${period === month ? "bg-accent-soft font-semibold text-accent" : "text-muted"}`}>{SHORT.format(new Date(`${month}-01T00:00:00Z`))}</span>
              </button>
              <div aria-hidden className={`pointer-events-none absolute top-0 z-10 hidden w-max rounded-lg border border-border bg-card px-3 py-2 text-sm shadow-(--shadow-float) group-focus-within:block group-hover:block ${index < 3 ? "left-1/2" : "right-1/2"}`}>
                <p className="font-medium">{periodLabel(month)}</p>
                <p className="flex justify-between gap-4 tabular-nums"><Key tone="bg-(--money-in)">เงินเข้า</Key>{formatBaht(income)}</p>
                <p className="flex justify-between gap-4 tabular-nums"><Key tone="bg-(--money-out)">เงินออก</Key>{formatBaht(expense)}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </figure>
  );
}
