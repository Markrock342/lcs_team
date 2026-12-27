"use client";

import { useState } from "react";
import { AlertTriangle, CalendarDays, Check, ChevronDown, FileText, HandCoins, Send } from "lucide-react";
import { Button, EmptyState } from "@/components/ui";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import type { Invoice } from "@/lib/extras-types";
import type { OwedRow, owedSummary } from "@/lib/finance/view";
import { formatBaht } from "@/lib/money";
import { neonRequest } from "@/lib/neon/client";
import { shortDay } from "@/lib/thai-date";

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

function Row({ row, today, onOpen, children }: { row: OwedRow; today: string; onOpen: (invoice: Invoice) => void; children: React.ReactNode }) {
  const { invoice } = row;
  return (
    <li className="ticket-card flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
      <button type="button" onClick={() => onOpen(invoice)} className="group min-w-0 flex-1 basis-52 text-left touch-manipulation">
        <span className="block font-semibold leading-snug wrap-anywhere group-hover:text-accent">{invoice.client?.name ?? "ไม่ระบุลูกค้า"}</span>
        <span className="mt-0.5 block truncate text-sm text-muted">{[invoice.title, invoice.doc_number].filter(Boolean).join(" · ")}</span>
        <span className="mt-1 block text-sm"><DueText row={row} today={today} /></span>
      </button>
      <span className="text-right max-sm:flex-1 max-sm:text-left">
        <span className="block text-lg font-semibold leading-tight tabular-nums">{formatBaht(row.left)}</span>
        {row.paid > 0 && <span className="block text-sm text-muted tabular-nums">จ่ายแล้ว {formatBaht(row.paid)}</span>}
      </span>
      {children}
    </li>
  );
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

  return (
    <div className="space-y-5">
      {summary.owed.length > 0 && (
        <dl className="flex flex-wrap items-end gap-x-10 gap-y-3">
          <div>
            <dt className="text-sm text-muted">ลูกค้าค้างจ่ายทั้งหมด {summary.owed.length} ใบ</dt>
            <dd className="text-[2rem] font-semibold leading-tight tabular-nums wrap-anywhere">{formatBaht(summary.total)}</dd>
          </div>
          {summary.lateCount > 0 && (
            <div>
              <dt className="text-sm text-muted">เลยกำหนดแล้ว {summary.lateCount} ใบ</dt>
              <dd className="text-xl font-semibold leading-snug tabular-nums text-(--status-red-fg)">{formatBaht(summary.lateTotal)}</dd>
            </div>
          )}
        </dl>
      )}

      {summary.owed.length > 0 ? (
        <ul className="stagger space-y-2.5" aria-label="ลูกค้าที่ค้างจ่าย">
          {summary.owed.map((row) => (
            <Row key={row.invoice.id} row={row} today={today} onOpen={onOpen}>
              <Button variant="secondary" onClick={() => onReceive(row.invoice)} aria-label={`รับเงินจาก ${row.invoice.client?.name ?? row.invoice.title}`}><HandCoins size={17} aria-hidden /> รับเงิน</Button>
            </Row>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon={<Check size={26} />}
          title="ไม่มีลูกค้าค้างจ่าย"
          description={summary.drafts.length ? "มีใบแจ้งหนี้ที่ยังเป็นร่างอยู่ด้านล่าง ส่งให้ลูกค้าแล้วกดส่งแล้ว" : "สร้างใบแจ้งหนี้แล้วยอดค้างจะขึ้นที่นี่"}
          action={summary.drafts.length ? undefined : <Button variant="secondary" onClick={onCreate}><FileText size={17} /> สร้างใบแจ้งหนี้</Button>}
        />
      )}

      {summary.drafts.length > 0 && (
        <section className="space-y-2.5">
          <button type="button" onClick={() => setShowDrafts((value) => !value)} aria-expanded={showDrafts} className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 font-semibold touch-manipulation hover:bg-card-hover">
            <ChevronDown size={18} aria-hidden className={`transition-transform ${showDrafts ? "" : "-rotate-90"}`} />
            ร่างที่ยังไม่ส่ง {summary.drafts.length} ใบ <span className="text-sm font-normal text-muted">ยังไม่นับเป็นยอดค้าง</span>
          </button>
          {showDrafts && (
            <ul className="space-y-2.5">
              {summary.drafts.map((row) => (
                <Row key={row.invoice.id} row={row} today={today} onOpen={onOpen}>
                  <Button variant="secondary" loading={sending === row.invoice.id} onClick={() => void markSent(row.invoice)}><Send size={16} aria-hidden /> ส่งแล้ว</Button>
                </Row>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
