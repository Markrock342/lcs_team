"use client";

import { useState } from "react";
import { Paperclip, Pencil, Trash2 } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { FormError } from "@/components/form-ui";
import { SlipPreviewModal } from "@/components/SlipPreviewModal";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import type { AccountingTransaction } from "@/lib/extras-types";
import { formatBaht } from "@/lib/money";
import { neonRequest } from "@/lib/neon/client";
import { shortDay } from "@/lib/thai-date";
import { FormModal } from "./FormModal";
import { EntryForm, type Books } from "./MoneyForms";

const SOURCE: Record<string, { label: string; undo: string }> = {
  invoice_payment: { label: "ลูกค้าจ่ายตามใบแจ้งหนี้", undo: "ใบแจ้งหนี้จะกลับไปค้างรับตามยอดนี้" },
  team_payout: { label: "โอนให้คนในทีม", undo: "รายการโอนให้คนในทีมจะถูกยกเลิกด้วย" },
  team_fund_contribution: { label: "เก็บเงินกองกลาง", undo: "รายการเก็บเงินกองกลางจะถูกยกเลิกด้วย" },
};

export function LedgerDetail({ entry, books, today, onClose }: { entry: AccountingTransaction; books: Books; today: string; onClose: () => void }) {
  const { confirm, toast } = useActionFeedback();
  const [view, setView] = useState<"detail" | "edit" | "slip">("detail");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const income = entry.type === "income";
  const source = entry.source_type ? SOURCE[entry.source_type] : undefined;

  async function cancel() {
    const agreed = await confirm({
      title: "ยกเลิกรายการนี้",
      message: `${entry.description} ${formatBaht(entry.amount)}\n${source ? `${source.undo}\n` : ""}ยอดจะหายจากบัญชี แต่ประวัติยังเก็บไว้ กู้คืนจากหน้าจอไม่ได้`,
      confirmLabel: "ยกเลิกรายการ",
      danger: true,
    });
    if (!agreed) return;
    setSaving(true);
    setError("");
    try {
      await neonRequest("/api/neon/accounting", { method: "DELETE", body: JSON.stringify({ id: entry.id }) });
      toast("ยกเลิกรายการแล้ว");
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ยกเลิกรายการไม่สำเร็จ ลองอีกครั้ง");
      setSaving(false);
    }
  }

  if (view === "slip") return <SlipPreviewModal open url={entry.slip_url} fileName={entry.slip_file_name} onClose={() => setView("detail")} />;
  if (view === "edit") return <FormModal onClose={() => setView("detail")} title="แก้ไขรายการ">{() => <EntryForm books={books} type={entry.type} entry={entry} onDone={onClose} />}</FormModal>;

  const facts: [string, string | null | undefined][] = [
    ["วันที่", shortDay(entry.transaction_date.slice(0, 10), today)],
    ["หมวด", entry.category?.name],
    ["ที่มา", source?.label ?? "บันทึกเอง"],
    ["ลูกค้า", entry.client?.name],
    ["สมาชิก", entry.member?.display_name],
    ["VAT", entry.vat_amount ? formatBaht(entry.vat_amount) : null],
    ["หมายเหตุ", entry.notes],
    ["แก้ไขล่าสุดโดย", entry.updater?.display_name],
  ];
  return (
    <Modal open onClose={() => { if (!saving) onClose(); }} title={income ? "เงินเข้า" : "เงินออก"}>
      <div className="space-y-5">
        <FormError message={error} />
        <div>
          <p className={`text-[2rem] font-semibold leading-tight tabular-nums wrap-anywhere ${income ? "text-(--status-green-fg)" : "text-(--status-red-fg)"}`}>{income ? "+" : "-"}{formatBaht(entry.amount)}</p>
          <p className="mt-1 font-medium wrap-anywhere">{entry.description}</p>
        </div>
        <dl className="divide-y divide-border">
          {facts.filter(([, value]) => value).map(([label, value]) => <div key={label} className="flex items-start justify-between gap-4 py-2.5"><dt className="shrink-0 text-muted">{label}</dt><dd className="min-w-0 whitespace-pre-line text-right font-medium wrap-anywhere">{value}</dd></div>)}
        </dl>
        {entry.slip_url && <Button variant="secondary" className="w-full" onClick={() => setView("slip")}><Paperclip size={16} aria-hidden /> ดูหลักฐาน</Button>}
        <div className="grid grid-cols-2 gap-2">
          <Button variant="secondary" disabled={saving} onClick={() => setView("edit")}><Pencil size={16} aria-hidden /> แก้ไข</Button>
          <Button variant="danger" loading={saving} onClick={() => void cancel()}><Trash2 size={16} aria-hidden /> ยกเลิกรายการ</Button>
        </div>
      </div>
    </Modal>
  );
}
