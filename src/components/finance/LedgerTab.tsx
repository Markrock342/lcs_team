"use client";

import { useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Download, FileText, Paperclip, SlidersHorizontal } from "lucide-react";
import { Button, EmptyState, Modal, Select } from "@/components/ui";
import { FormActions, FormDisclosure } from "@/components/form-ui";
import { FilterTabs, RowMenu } from "@/components/mobile-ui";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { SavedViewsBar } from "@/components/workspace/SavedViewsBar";
import { exportToCSV } from "@/lib/activity";
import { exportAccountingReportPdf } from "@/lib/export-pdf";
import type { AccountingTransaction } from "@/lib/extras-types";
import { summarizeAccounting } from "@/lib/finance";
import { byDay, inPeriod, periodLabel, periodOptions } from "@/lib/finance/view";
import { formatBaht } from "@/lib/money";
import { neonRequest } from "@/lib/neon/client";
import { shortDay } from "@/lib/thai-date";
import type { Books } from "./MoneyForms";
import { LedgerDetail } from "./LedgerDetail";

type Filters = { type: string; category: string; member: string; client: string };
const NO_FILTER: Filters = { type: "all", category: "", member: "", client: "" };

/** ยอดติดลบเป็น -฿1,000 ไม่ใช่ ฿-1,000 */
const signed = (value: number) => `${value < 0 ? "-" : ""}${formatBaht(Math.abs(value))}`;

function Total({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return <div className="min-w-0"><dt className="text-sm text-muted">{label}</dt><dd className={`font-semibold tabular-nums wrap-anywhere ${tone}`}>{value}</dd></div>;
}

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

  return (
    <div className="space-y-5">
      {unposted > 0 && <UnpostedNotice count={unposted} />}

      <section aria-label={`สรุปบัญชี ${label}`} className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm text-muted">สุทธิช่วงนี้ (เงินเข้าหักเงินออก)</p>
            <p className={`text-[2rem] font-semibold leading-tight tabular-nums wrap-anywhere ${totals.net < 0 ? "text-(--status-red-fg)" : ""}`}>{signed(totals.net)}</p>
          </div>
          <Select aria-label="ช่วงเวลา" value={period} onChange={(event) => setPeriod(event.target.value)}>
            <optgroup label="เดือน">{options.months.map((month) => <option key={month} value={month}>{periodLabel(month)}</option>)}</optgroup>
            <optgroup label="ทั้งปี">{options.years.map((year) => <option key={year} value={year}>{periodLabel(year)}</option>)}</optgroup>
            <option value="all">ทั้งหมด</option>
          </Select>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-5">
          <Total label="เงินเข้า" value={formatBaht(totals.income)} tone="text-(--status-green-fg)" />
          <Total label="เงินออก" value={formatBaht(totals.expense)} tone="text-(--status-red-fg)" />
          <Total label="กองกลาง" value={signed(totals.fund)} />
          <Total label="VAT ขาย" value={formatBaht(totals.vatIn)} />
          <Total label="VAT ซื้อ" value={formatBaht(totals.vatOut)} />
        </dl>
      </section>

      <div className="flex flex-wrap items-center gap-2">
        <FilterTabs
          active={filters.type}
          onChange={(type) => set({ type })}
          tabs={[
            { key: "all", label: "ทั้งหมด", count: matching.length },
            { key: "income", label: "เงินเข้า", count: matching.filter((entry) => entry.type === "income").length },
            { key: "expense", label: "เงินออก", count: matching.filter((entry) => entry.type === "expense").length },
          ]}
        />
        <span className="ml-auto flex items-center gap-2">
          <Button variant="secondary" onClick={() => setFiltering(true)} className={active ? "border-accent! text-accent!" : ""}><SlidersHorizontal size={16} aria-hidden /> ตัวกรอง{active ? ` (${active})` : ""}</Button>
          <RowMenu items={[{ label: "ส่งออก CSV", icon: <Download size={16} />, onClick: exportCsv }, { label: "ส่งออก PDF", icon: <FileText size={16} />, onClick: () => void exportPdf() }]} />
        </span>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={<FileText size={26} />}
          title={active || filters.type !== "all" ? "ไม่พบรายการตามตัวกรอง" : `ยังไม่มีรายการใน${label}`}
          description={active || filters.type !== "all" ? "ลองล้างตัวกรองหรือเปลี่ยนช่วงเวลา" : "กดรับเงินหรือจ่ายเงินด้านบนเพื่อบันทึกรายการแรก"}
          action={active || filters.type !== "all" ? <Button variant="secondary" onClick={() => setFilters(NO_FILTER)}>ล้างตัวกรอง</Button> : undefined}
        />
      ) : (
        <div className="space-y-4">
          {byDay(shown).map(({ day, entries, net }) => (
            <section key={day}>
              <h3 className="flex justify-between gap-3 border-b border-border pb-1.5 text-sm font-semibold"><span>{shortDay(day, today)}</span><span className="font-normal text-muted tabular-nums">สุทธิ {signed(net)}</span></h3>
              <ul className="divide-y divide-border">
                {entries.map((entry) => {
                  const income = entry.type === "income";
                  return (
                    <li key={entry.id}>
                      <button type="button" onClick={() => setOpenId(entry.id)} className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-3 text-left transition-colors hover:bg-card-hover touch-manipulation">
                        <span aria-hidden className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${income ? "bg-(--status-green-bg) text-(--status-green-fg)" : "bg-(--status-red-bg) text-(--status-red-fg)"}`}>{income ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium leading-snug wrap-anywhere">{entry.description}</span>
                          <span className="flex items-center gap-1.5 text-sm text-muted"><span className="truncate">{[entry.category?.name, entry.client?.name ?? entry.member?.display_name].filter(Boolean).join(" · ")}</span>{entry.slip_url && <Paperclip size={14} aria-label="มีหลักฐานแนบ" className="shrink-0" />}</span>
                        </span>
                        <span className={`shrink-0 font-semibold tabular-nums ${income ? "text-(--status-green-fg)" : "text-(--status-red-fg)"}`}><span className="sr-only">{income ? "เงินเข้า" : "เงินออก"} </span>{income ? "+" : "-"}{formatBaht(entry.amount)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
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
