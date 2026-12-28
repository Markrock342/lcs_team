"use client";

import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Download, FileText, Paperclip, SlidersHorizontal } from "lucide-react";
import { Button, Card, CardHeader, EmptyState, Modal, Select } from "@/components/ui";
import { FormActions, FormDisclosure } from "@/components/form-ui";
import { FilterTabs, RowMenu } from "@/components/mobile-ui";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { SavedViewsBar } from "@/components/workspace/SavedViewsBar";
import { useWide } from "@/hooks/useWide";
import { exportToCSV } from "@/lib/activity";
import { exportAccountingReportPdf } from "@/lib/export-pdf";
import type { AccountingTransaction } from "@/lib/extras-types";
import { summarizeAccounting } from "@/lib/finance";
import { byDay, categoryTotals, inPeriod, monthlyFlow, periodLabel, periodOptions } from "@/lib/finance/view";
import { formatBaht } from "@/lib/money";
import { neonRequest } from "@/lib/neon/client";
import { shortDay } from "@/lib/thai-date";
import type { Books } from "./MoneyForms";
import { LedgerDetail } from "./LedgerDetail";
import { MonthlyFlow } from "./MonthlyFlow";
import { ShareBars } from "./ShareBars";

type Filters = { type: string; category: string; member: string; client: string };
const NO_FILTER: Filters = { type: "all", category: "", member: "", client: "" };

/** ยอดติดลบเป็น -฿1,000 ไม่ใช่ ฿-1,000 */
const signed = (value: number) => `${value < 0 ? "-" : ""}${formatBaht(Math.abs(value))}`;

const BLEED = "max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!";

function UnpostedNotice({ count }: { count: number }) {
  const { toast } = useActionFeedback();
  const [saving, setSaving] = useState(false);
  async function postMissing() {
    setSaving(true);
    try {
      const { posted } = await neonRequest<{ posted: number }>("/api/neon/accounting", { method: "POST", body: JSON.stringify({ resource: "post-missing" }) });
      toast(`ลงบัญชีให้แล้ว ${posted} รายการ`);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "ลงบัญชีไม่สำเร็จ ลองอีกครั้ง");
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-(--status-amber-bg) px-4 py-3 text-(--status-amber-fg)">
      <p className="min-w-0 flex-1 basis-60">มีเงินที่รับจากลูกค้าแล้ว {count} รายการแต่ยังไม่อยู่ในบัญชี ยอดด้านล่างจึงยังไม่ครบ</p>
      <Button variant="secondary" loading={saving} onClick={() => void postMissing()}>ลงบัญชีให้ครบ</Button>
    </div>
  );
}

export function LedgerTab({ transactions, unposted, books, today }: { transactions: AccountingTransaction[]; unposted: number; books: Books; today: string }) {
  const { toast } = useActionFeedback();
  const [period, setPeriod] = useState(today.slice(0, 7));
  const [filters, setFilters] = useState<Filters>(NO_FILTER);
  const [filtering, setFiltering] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const options = useMemo(() => periodOptions(transactions.map((entry) => entry.transaction_date), today), [transactions, today]);
  const inRange = useMemo(() => transactions.filter((entry) => inPeriod(entry.transaction_date, period)), [transactions, period]);
  const totals = useMemo(() => summarizeAccounting(inRange), [inRange]);
  const matching = inRange.filter((entry) => (!filters.category || entry.category_id === filters.category) && (!filters.member || entry.member_id === filters.member) && (!filters.client || entry.client_id === filters.client));
  const shown = matching.filter((entry) => filters.type === "all" || entry.type === filters.type);
  const active = [filters.category, filters.member, filters.client].filter(Boolean).length;
  const set = (change: Partial<Filters>) => setFilters((current) => ({ ...current, ...change }));
  const opened = transactions.find((entry) => entry.id === openId);
  const label = periodLabel(period);
  const wide = useWide("(min-width: 80rem)");
  // กราฟจบที่เดือนนี้ เว้นแต่กำลังดูเดือนที่เก่ากว่านั้น
  const months = useMemo(() => {
    const now = today.slice(0, 7);
    const recent = monthlyFlow(transactions, now);
    return period.length === 7 && period < recent[0].month ? monthlyFlow(transactions, period) : recent;
  }, [transactions, period, today]);
  const spent = useMemo(() => categoryTotals(inRange, "expense"), [inRange]);

  function exportCsv() {
    exportToCSV(
      `บัญชี-${label}.csv`,
      ["ประเภท", "วันที่", "หมวด", "รายการ", "ลูกค้าหรือสมาชิก", "VAT", "จำนวนเงิน", "หมายเหตุ"],
      shown.map((entry) => [entry.type === "income" ? "เงินเข้า" : "เงินออก", entry.transaction_date.slice(0, 10), entry.category?.name ?? "", entry.description, entry.client?.name ?? entry.member?.display_name ?? "", String(entry.vat_amount ?? 0), String(entry.type === "income" ? entry.amount : -entry.amount), entry.notes ?? ""]),
    );
  }

  async function exportPdf() {
    if (exporting) return;
    setExporting(true);
    toast("กำลังสร้างไฟล์ PDF");
    try {
      // ยอดสรุปในไฟล์ต้องตรงกับรายการที่อยู่ในไฟล์
      await exportAccountingReportPdf({ periodLabel: label, summary: summarizeAccounting(shown), transactions: shown });
    } catch (cause) {
      console.error("[finance] export pdf", cause);
      toast("สร้างไฟล์ PDF ไม่สำเร็จ ลองส่งออกเป็น CSV แทน");
    } finally {
      setExporting(false);
    }
  }

  const side = [["กองกลาง", signed(totals.fund)], ["VAT ขาย", formatBaht(totals.vatIn)], ["VAT ซื้อ", formatBaht(totals.vatOut)]];
  const summary = (
    <section aria-label={`สรุปบัญชี ${label}`} data-content className="on-rail rounded-2xl bg-rail p-5 text-rail-muted max-lg:-mx-4 max-lg:rounded-none max-lg:px-4 max-lg:py-4">
      <div className="flex flex-wrap-reverse items-start justify-between gap-3 xl:flex-col-reverse xl:flex-nowrap">
        <div>
          <p className="text-sm">สุทธิ (เงินเข้าหักเงินออก)</p>
          <p className="text-3xl font-semibold tabular-nums text-rail-fg">{signed(totals.net)}</p>
        </div>
        <div className="w-44 shrink-0 text-foreground xl:w-full">
          <Select aria-label="ช่วงเวลา" value={period} onChange={(event) => setPeriod(event.target.value)}>
            <optgroup label="เดือน">{[...new Set([period.length === 7 ? period : options.months[0], ...options.months])].sort().reverse().map((month) => <option key={month} value={month}>{periodLabel(month)}</option>)}</optgroup>
            <optgroup label="ทั้งปี">{options.years.map((year) => <option key={year} value={year}>{periodLabel(year)}</option>)}</optgroup>
            <option value="all">ทั้งหมด</option>
          </Select>
        </div>
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-1 xl:mt-4 xl:flex-col xl:gap-y-2">
        <div className="flex items-baseline justify-between gap-2"><dt className="flex items-center gap-1 text-sm"><ArrowDownLeft size={15} aria-hidden />เงินเข้า</dt><dd className="font-semibold tabular-nums text-rail-fg">{formatBaht(totals.income)}</dd></div>
        <div className="flex items-baseline justify-between gap-2"><dt className="flex items-center gap-1 text-sm"><ArrowUpRight size={15} aria-hidden />เงินออก</dt><dd className="font-semibold tabular-nums text-rail-fg">{formatBaht(totals.expense)}</dd></div>
      </dl>
    </section>
  );
  const others = (
    <>
      <Card className={`overflow-clip ${BLEED}`}>
        <CardHeader title="เงินออกตามหมวด" />
        {spent.length ? <ShareBars rows={spent} /> : <p className="p-4 text-sm text-muted">ไม่มีเงินออกใน{label}</p>}
      </Card>
      <Card className={`overflow-clip ${BLEED}`}>
        <CardHeader title="กองกลางและ VAT" />
        <dl className="divide-y divide-border">{side.map(([name, value]) => <div key={name} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm"><dt className="text-muted">{name}</dt><dd className="font-medium tabular-nums">{value}</dd></div>)}</dl>
      </Card>
    </>
  );
  const chart = <Card className={`p-4 ${BLEED}`}><MonthlyFlow months={months} period={period} onPick={setPeriod} /></Card>;
  const filtered = Boolean(active) || filters.type !== "all";
  const list = (
    <Card className={`min-w-0 overflow-clip ${BLEED}`}>
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <div className="min-w-0 flex-1"><FilterTabs
          active={filters.type}
          onChange={(type) => set({ type })}
          tabs={[
            { key: "all", label: "ทั้งหมด", count: matching.length },
            { key: "income", label: "เข้า", count: matching.filter((entry) => entry.type === "income").length },
            { key: "expense", label: "ออก", count: matching.filter((entry) => entry.type === "expense").length },
          ]}
        /></div>
        <span className="flex shrink-0 items-center gap-1">
          <Button variant="secondary" onClick={() => setFiltering(true)} aria-label={active ? `ตัวกรอง ใช้อยู่ ${active}` : "ตัวกรอง"} className={active ? "border-accent! text-accent!" : ""}><SlidersHorizontal size={16} aria-hidden /><span className="max-sm:hidden">ตัวกรอง</span>{active > 0 && <span className="tabular-nums">{active}</span>}</Button>
          <RowMenu items={[{ label: "ส่งออก CSV", icon: <Download size={16} />, onClick: exportCsv }, { label: "ส่งออก PDF", icon: <FileText size={16} />, onClick: () => void exportPdf() }]} />
        </span>
      </div>
      {shown.length === 0 ? (
        <EmptyState
          icon={<FileText size={26} />}
          title={filtered ? "ไม่พบรายการตามตัวกรอง" : `ยังไม่มีรายการใน${label}`}
          description={filtered ? "ลองล้างตัวกรองหรือเปลี่ยนช่วงเวลา" : "กดรับเงินหรือจ่ายเงินเพื่อบันทึกรายการแรก"}
          action={filtered ? <Button variant="secondary" onClick={() => setFilters(NO_FILTER)}>ล้างตัวกรอง</Button> : undefined}
        />
      ) : byDay(shown).map(({ day, entries, net }) => (
        <section key={day} className="border-border not-first:border-t">
          <h3 className="flex justify-between gap-3 border-b border-border bg-surface-soft px-4 py-1.5 text-sm font-medium"><span>{shortDay(day, today)}</span><span className="font-normal text-muted tabular-nums">สุทธิ {signed(net)}</span></h3>
          <ul className="divide-y divide-border">
            {entries.map((entry) => {
              const income = entry.type === "income";
              const Icon = income ? ArrowDownLeft : ArrowUpRight;
              return (
                <li key={entry.id}>
                  <button type="button" onClick={() => setOpenId(entry.id)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-card-hover touch-manipulation lg:min-h-11">
                    <Icon size={18} aria-hidden className={`shrink-0 ${income ? "text-(--status-green-fg)" : "text-muted"}`} />
                    <span className="min-w-0 flex-1 lg:grid lg:grid-cols-[minmax(0,1fr)_15rem] lg:items-center lg:gap-4">
                      <span className="block truncate font-medium">{entry.description}</span>
                      <span className="flex items-center gap-1.5 text-sm text-muted"><span className="truncate">{[entry.category?.name, entry.client?.name ?? entry.member?.display_name].filter(Boolean).join(" · ")}</span>{entry.slip_url && <Paperclip size={14} aria-label="มีหลักฐานแนบ" className="shrink-0" />}</span>
                    </span>
                    <span className={`shrink-0 text-right font-semibold tabular-nums lg:min-w-28 ${income ? "text-(--status-green-fg)" : ""}`}><span className="sr-only">{income ? "เงินเข้า" : "เงินออก"} </span>{income ? "+" : "-"}{formatBaht(entry.amount)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </Card>
  );

  return (
    <div className={`space-y-4 lg:space-y-6 ${unposted > 0 ? "" : "max-lg:-mt-4"}`}>
      {unposted > 0 && <UnpostedNotice count={unposted} />}
      {wide ? (
        <div className="grid grid-cols-[20rem_minmax(0,1fr)] items-start gap-6">
          <div className="space-y-6">{summary}{others}</div>
          <div className="min-w-0 space-y-6">{chart}{list}</div>
        </div>
      ) : (
        <>
          {summary}
          <div className="max-lg:-mt-4">{list}</div>
          <FormDisclosure title="กราฟ หมวด และ VAT"><div className="space-y-4">{chart}{others}</div></FormDisclosure>
        </>
      )}

      <Modal open={filtering} onClose={() => setFiltering(false)} title="ตัวกรอง">
        <div className="space-y-4">
          <Select label="หมวด" value={filters.category} onChange={(event) => set({ category: event.target.value })}>
            <option value="">ทุกหมวด</option>
            {books.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </Select>
          <Select label="ลูกค้า" value={filters.client} onChange={(event) => set({ client: event.target.value })}>
            <option value="">ทุกลูกค้า</option>
            {books.clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
          </Select>
          <Select label="สมาชิก" value={filters.member} onChange={(event) => set({ member: event.target.value })}>
            <option value="">ทุกคน</option>
            {books.members.map((member) => <option key={member.id} value={member.id}>{member.display_name}</option>)}
          </Select>
          <FormDisclosure title="มุมมองที่บันทึกไว้" hint="ใช้ตัวกรองชุดเดิมซ้ำได้">
            <SavedViewsBar
              page="finance"
              filters={{ view: filters.type, period, category: filters.category, member: filters.member, client: filters.client }}
              onApply={(saved) => {
                setFilters({ type: ["income", "expense"].includes(saved.view) ? saved.view : "all", category: saved.category ?? "", member: saved.member ?? "", client: saved.client ?? "" });
                // มุมมองเก่าเก็บช่วงเวลาเป็นคำว่า month/year
                if (saved.period) setPeriod(saved.period === "month" ? today.slice(0, 7) : saved.period === "year" ? today.slice(0, 4) : saved.period);
                setFiltering(false);
              }}
            />
          </FormDisclosure>
          <FormActions>
            <Button variant="secondary" onClick={() => setFilters(NO_FILTER)}>ล้างตัวกรอง</Button>
            <Button onClick={() => setFiltering(false)}>ดู {shown.length} รายการ</Button>
          </FormActions>
        </div>
      </Modal>

      {opened && <LedgerDetail key={opened.id} entry={opened} books={books} today={today} onClose={() => setOpenId(null)} />}
    </div>
  );
}
