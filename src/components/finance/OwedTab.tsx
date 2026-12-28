"use client";

import { useState } from "react";
import { AlertTriangle, CalendarDays, Check, ChevronDown, FileText, HandCoins, Send } from "lucide-react";
import { SplitView } from "@/components/SplitView";
import { Button, Card, CardHeader, EmptyState } from "@/components/ui";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import type { Invoice } from "@/lib/extras-types";
import { owedAges, type OwedRow, type owedSummary } from "@/lib/finance/view";
import { formatBaht } from "@/lib/money";
import { neonRequest } from "@/lib/neon/client";
import { shortDay } from "@/lib/thai-date";
import { ShareBars } from "./ShareBars";

type Props = {
  summary: ReturnType<typeof owedSummary>;
  today: string;
  onReceive: (invoice: Invoice) => void;
  onOpen: (invoice: Invoice) => void;
  onCreate: () => void;
};

function DueText({ row, today }: { row: OwedRow; today: string }) {
  if (row.late === null) return <span className="text-muted">ไม่มีวันครบกำหนด</span>;
  if (row.late > 0) return <span className="inline-flex items-center gap-1 font-semibold text-(--status-red-fg)"><AlertTriangle size={14} aria-hidden />เลยกำหนด {row.late} วัน</span>;
  if (row.late === 0) return <span className="font-semibold text-(--status-amber-fg)">ครบกำหนดวันนี้</span>;
  return <span className="inline-flex items-center gap-1 text-muted"><CalendarDays size={14} aria-hidden />ครบกำหนด {shortDay(row.invoice.due_date!.slice(0, 10), today)}</span>;
}

const BLEED = "max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!";
const COLUMNS = "lg:grid lg:grid-cols-[minmax(0,1fr)_11rem_10rem_8rem] lg:items-center lg:gap-4";

function Row({ row, today, onOpen, children }: { row: OwedRow; today: string; onOpen: (invoice: Invoice) => void; children: React.ReactNode }) {
  const { invoice } = row;
  return (
    <li className={`relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 hover:bg-card-hover lg:py-2 ${COLUMNS}`}>
      <button type="button" onClick={() => onOpen(invoice)} className="group min-w-0 text-left touch-manipulation after:absolute after:inset-0">
        <span className="block truncate font-semibold group-hover:text-accent">{invoice.client?.name ?? "ไม่ระบุลูกค้า"}</span>
        <span className="block truncate text-sm text-muted">{[invoice.title, invoice.doc_number].filter(Boolean).join(" · ")}</span>
      </button>
      <span className="text-right lg:order-2">
        <span className="block font-semibold tabular-nums">{formatBaht(row.left)}</span>
        {row.paid > 0 && <span className="block text-xs text-muted tabular-nums">จ่ายแล้ว {formatBaht(row.paid)}</span>}
      </span>
      <span className="text-sm lg:order-1"><DueText row={row} today={today} /></span>
      <span className="relative z-1 justify-self-end lg:order-3">{children}</span>
    </li>
  );
}

function RowHead({ last }: { last: string }) {
  return <div aria-hidden className={`hidden border-b border-border bg-surface-soft px-4 py-1.5 text-sm text-muted ${COLUMNS}`}><span>ลูกค้า</span><span>ครบกำหนด</span><span className="text-right">{last}</span><span /></div>;
}

/** หน้าแรกของการเงิน: ใครค้างจ่ายเท่าไร เลยกี่วัน และกดรับเงินได้จากแถวนั้น */
export function OwedTab({ summary, today, onReceive, onOpen, onCreate }: Props) {
  const { toast } = useActionFeedback();
  const [showDrafts, setShowDrafts] = useState(false);
  const [sending, setSending] = useState<string | null>(null);

  async function markSent(invoice: Invoice) {
    setSending(invoice.id);
    try {
      await neonRequest("/api/neon/invoices", { method: "PATCH", body: JSON.stringify({ id: invoice.id, status: "sent", expected_updated_at: invoice.updated_at }) });
      toast(`ย้าย ${invoice.client?.name ?? invoice.title} มาอยู่ในรายการค้างรับแล้ว`);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "เปลี่ยนสถานะไม่สำเร็จ ลองอีกครั้ง");
    } finally {
      setSending(null);
    }
  }

  const ages = owedAges(summary.owed);
  const coming = summary.owed.filter((row) => row.late !== null && row.late <= 0).slice(0, 5);
  const side = summary.owed.length > 0 && (
    <>
      <Card className={`overflow-clip ${BLEED}`}>
        <CardHeader title="ค้างมานานแค่ไหน" />
        <ShareBars rows={ages.map(({ label, count, total, late }) => ({ name: label, note: count ? `${count} ใบ` : undefined, total, late }))} />
      </Card>
      {coming.length > 0 && (
        <Card className="overflow-clip max-xl:hidden">
          <CardHeader title="ครบกำหนดถัดไป" />
          <ul className="divide-y divide-border">
            {coming.map(({ invoice, left, late }) => (
              <li key={invoice.id}>
                <button type="button" onClick={() => onOpen(invoice)} className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-sm hover:bg-card-hover">
                  <span className="w-20 shrink-0 whitespace-nowrap text-muted">{late === 0 ? "วันนี้" : shortDay(invoice.due_date!.slice(0, 10), today)}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{invoice.client?.name ?? invoice.title}</span>
                  <span className="shrink-0 tabular-nums">{formatBaht(left)}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );

  const list = (
    <div className="space-y-4 lg:space-y-6">
      {summary.owed.length > 0 ? (
        <>
          <section aria-label="ยอดค้างรับ" data-content className="on-rail flex flex-wrap items-end justify-between gap-x-10 gap-y-2 rounded-2xl bg-rail p-5 text-rail-muted max-lg:-mx-4 max-lg:-mt-4 max-lg:rounded-none max-lg:px-4 max-lg:py-4 lg:px-6">
            <div>
              <p className="text-sm">ลูกค้าค้างจ่ายทั้งหมด {summary.owed.length} ใบ</p>
              <p className="text-3xl font-semibold tabular-nums text-rail-fg wrap-anywhere">{formatBaht(summary.total)}</p>
            </div>
            {summary.lateCount > 0 && (
              <div className="lg:text-right">
                <p className="flex items-center gap-1.5 text-sm"><AlertTriangle size={14} aria-hidden />เลยกำหนดแล้ว {summary.lateCount} ใบ</p>
                <p className="text-xl font-semibold tabular-nums text-rail-fg">{formatBaht(summary.lateTotal)}</p>
              </div>
            )}
          </section>
          <Card className={`overflow-clip max-lg:-mt-4 max-lg:border-t-0! ${BLEED}`}>
            <RowHead last="ค้างอยู่" />
            <ul className="divide-y divide-border" aria-label="ลูกค้าที่ค้างจ่าย">
              {summary.owed.map((row) => (
                <Row key={row.invoice.id} row={row} today={today} onOpen={onOpen}>
                  <Button variant="secondary" onClick={() => onReceive(row.invoice)} aria-label={`รับเงินจาก ${row.invoice.client?.name ?? row.invoice.title}`}><HandCoins size={17} aria-hidden /> รับเงิน</Button>
                </Row>
              ))}
            </ul>
          </Card>
        </>
      ) : (
        <EmptyState
          icon={<Check size={26} />}
          title="ไม่มีลูกค้าค้างจ่าย"
          description={summary.drafts.length ? "มีใบแจ้งหนี้ที่ยังเป็นร่างอยู่ด้านล่าง ส่งให้ลูกค้าแล้วกดส่งแล้ว" : "สร้างใบแจ้งหนี้แล้วยอดค้างจะขึ้นที่นี่"}
          action={summary.drafts.length ? undefined : <Button variant="secondary" onClick={onCreate}><FileText size={17} /> สร้างใบแจ้งหนี้</Button>}
        />
      )}

      {summary.drafts.length > 0 && (
        <Card className={`overflow-clip ${BLEED}`}>
          <button type="button" onClick={() => setShowDrafts((value) => !value)} aria-expanded={showDrafts} className="flex min-h-13 w-full items-center gap-2 px-4 text-left touch-manipulation hover:bg-card-hover">
            <span className="min-w-0 flex-1"><span className="font-semibold">ร่างที่ยังไม่ส่ง {summary.drafts.length} ใบ</span> <span className="text-sm text-muted">ยังไม่นับเป็นยอดค้าง</span></span>
            <ChevronDown size={18} aria-hidden className={`shrink-0 text-muted transition-transform ${showDrafts ? "rotate-180" : ""}`} />
          </button>
          {showDrafts && (
            <ul className="divide-y divide-border border-t border-border">
              {summary.drafts.map((row) => (
                <Row key={row.invoice.id} row={row} today={today} onOpen={onOpen}>
                  <Button variant="secondary" loading={sending === row.invoice.id} onClick={() => void markSent(row.invoice)}><Send size={16} aria-hidden /> ส่งแล้ว</Button>
                </Row>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
  return side ? <SplitView sideLabel="สรุปยอดค้าง" from="xl" width="sm" side={side}>{list}</SplitView> : list;
}
