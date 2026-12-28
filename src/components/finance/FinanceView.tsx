"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { HandCoins, Send } from "lucide-react";
import { AccessDenied } from "@/components/AccessDenied";
import { PageHeader, PageShell, SegmentedTabs } from "@/components/mobile-ui";
import { useRole } from "@/components/RoleProvider";
import { ListSkeleton } from "@/components/Skeleton";
import { ErrorState } from "@/components/ui";
import { useWide } from "@/hooks/useWide";
import { useData } from "@/lib/data/use-data";
import type { AccountingCategory, AccountingTransaction, Invoice, TeamPayout } from "@/lib/extras-types";
import { owedSummary } from "@/lib/finance/view";
import { emptyForm, type DocumentFormData } from "@/lib/invoice-documents";
import { mergeProfileBank } from "@/lib/team-banks";
import { thaiDay } from "@/lib/thai-date";
import type { Client, Profile } from "@/lib/types";
import { BanksTab } from "./BanksTab";
import { DocumentEditor } from "./DocumentEditor";
import { DocumentPreview } from "./DocumentPreview";
import { DocumentsTab, PickDocument } from "./DocumentsTab";
import { LedgerTab } from "./LedgerTab";
import { PayMoney, ReceiveMoney, type ReceiveWay } from "./MoneyDialog";
import { OwedTab } from "./OwedTab";

type Tab = "owed" | "ledger" | "documents" | "banks";
type Dialog =
  | { kind: "receive"; way?: ReceiveWay; invoiceId?: string }
  | { kind: "pay"; payeeId?: string }
  | { kind: "pick" }
  | { kind: "edit"; invoice?: Invoice; start?: DocumentFormData }
  | { kind: "open"; invoice: Invoice };

/** ข้อมูลเงินที่เก่ากว่านี้ไม่โชว์ระหว่างรอของใหม่ */
const FRESH = { maxAgeMs: 60_000 };
const TABS: { key: Tab; label: string; books?: boolean }[] = [
  { key: "owed", label: "ค้างรับ" },
  { key: "ledger", label: "เงินเข้า-ออก", books: true },
  { key: "documents", label: "เอกสาร" },
  { key: "banks", label: "บัญชีรับโอน", books: true },
];

/** ลิงก์จากเมนูลัด การแจ้งเตือน และหน้าวันนี้ เปิดฟอร์มให้เลย */
function dialogFromLink(params: URLSearchParams): Dialog | null {
  const invoiceId = params.get("receive");
  if (invoiceId) return { kind: "receive", invoiceId };
  if (params.get("income") === "1") return { kind: "receive" };
  if (params.get("fund") === "1") return { kind: "receive", way: "fund" };
  return params.get("pay") === "1" ? { kind: "pay" } : null;
}

export function FinanceView() {
  const params = useSearchParams();
  const { can, canViewFinance: canKeepBooks } = useRole();
  const allowed = canKeepBooks || can("manage_invoices");
  const tabs = TABS.filter((tab) => canKeepBooks || !tab.books);
  const tab = tabs.find(({ key }) => key === params.get("tab"))?.key ?? "owed";
  const [picked, setPicked] = useState<Dialog | null>(null);
  // ใบที่แสดงในแผงข้างรายการ แยกจากหน้าต่าง ปิดฟอร์มแล้วแผงจึงยังเป็นใบเดิม
  const [beside, setBeside] = useState<Invoice>();
  const today = thaiDay();
  // จอกว้าง: แท็บเอกสารแสดงตัวอย่างข้างรายการ จึงไม่ต้องเปิดหน้าต่าง
  const docked = useWide("(min-width: 80rem)") && tab === "documents";

  const documents = useData<{ invoices: Invoice[]; clients: Client[] }>(allowed ? "/api/neon/invoices" : null, FRESH);
  const linkedDocument = documents.data?.invoices.find((invoice) => invoice.id === params.get("doc"));
  const linked: Dialog | null = linkedDocument ? { kind: "open", invoice: linkedDocument } : dialogFromLink(params);
  // มีลิงก์ใหม่เข้ามาขณะเปิดหน้าต่างค้างไว้ ให้ลิงก์ชนะ
  const address = params.toString();
  const [seen, setSeen] = useState(address);
  if (seen !== address) {
    setSeen(address);
    if (dialogFromLink(params) || params.get("doc")) setPicked(null);
  }
  const wanted = picked ?? linked;
  const dialog = wanted?.kind === "pay" && !canKeepBooks ? null : wanted;
  // บัญชีและรายชื่อโหลดเมื่อต้องใช้เท่านั้น หน้าแรกจึงมีคำขอเดียว
  const needBooks = canKeepBooks && (tab === "ledger" || tab === "banks" || dialog?.kind === "pay" || dialog?.kind === "receive");
  const ledger = useData<{ transactions: AccountingTransaction[]; categories: AccountingCategory[]; payouts: TeamPayout[]; unposted: number }>(needBooks ? "/api/neon/accounting" : null, FRESH);
  const people = useData<{ profiles: Profile[] }>(needBooks ? "/api/neon/profiles" : null, FRESH);

  const invoices = documents.data?.invoices;
  const clients = documents.data?.clients;
  const owed = useMemo(() => (invoices ? owedSummary(invoices, today) : null), [invoices, today]);
  const members = useMemo(() => people.data?.profiles.filter((person) => person.role !== "guest").map(mergeProfileBank), [people.data]);
  const books = ledger.data && members && clients ? { categories: ledger.data.categories, members, clients } : undefined;
  const failed = documents.error ?? (needBooks ? ledger.error ?? people.error : null);
  const retry = () => { void documents.reload(); if (needBooks) { void ledger.reload(); void people.reload(); } };

  const goTo = (next: Tab) => window.history.replaceState(null, "", next === "owed" ? "/finance" : `/finance?tab=${next}`);
  function open(next: Dialog | null) {
    if (docked && linkedDocument) setBeside(linkedDocument);
    if (docked && next?.kind === "open") {
      setBeside(next.invoice);
      setPicked(null);
    } else setPicked(next);
    // ฟอร์มที่เปิดจากลิงก์: ปิดแล้วเอาคำสั่งออกจากที่อยู่ ไม่งั้นรีเฟรชแล้วเปิดซ้ำ
    if (linked) goTo(tab);
  }
  const close = () => open(null);
  const openInvoice = (invoice: Invoice) => open({ kind: "open", invoice });
  const receive = (invoice: Invoice) => open({ kind: "receive", invoiceId: invoice.id });
  const createInvoice = () => open({ kind: "edit", start: emptyForm("invoice") });

  if (!allowed) return <AccessDenied title="ไม่มีสิทธิ์เข้าการเงิน" message="หน้านี้ใช้ได้เฉพาะแอดมิน บัญชี PM และเซลส์" />;

  function content() {
    if (tab === "owed" && owed) return <OwedTab summary={owed} today={today} onReceive={receive} onOpen={openInvoice} onCreate={createInvoice} />;
    if (tab === "documents" && invoices) return <DocumentsTab invoices={invoices} today={today} docked={docked} selected={linkedDocument ?? beside} onCreate={() => open({ kind: "pick" })} onStart={(start) => open({ kind: "edit", start })} onOpen={openInvoice} onEdit={(invoice) => open({ kind: "edit", invoice })} onReceive={receive} />;
    if (tab === "ledger" && ledger.data && books) return <LedgerTab transactions={ledger.data.transactions} unposted={ledger.data.unposted} books={books} today={today} />;
    if (tab === "banks" && ledger.data && members) return <BanksTab members={members} payouts={ledger.data.payouts} today={today} onPay={(payeeId) => open({ kind: "pay", payeeId })} />;
    if (failed) return <ErrorState title="โหลดข้อมูลการเงินไม่สำเร็จ" description={failed.message} onRetry={retry} />;
    return <ListSkeleton rows={6} label="กำลังโหลดข้อมูลการเงิน" />;
  }

  const booksState = { books, error: failed, retry };
  return (
    <PageShell>
      <PageHeader
        title="การเงิน"
        tabs={<SegmentedTabs<Tab> label="เลือกหน้าการเงิน" tabs={tabs.map(({ key, label }) => ({ key, label }))} active={tab} onChange={goTo} />}
        secondary={canKeepBooks && { label: "จ่ายเงิน", icon: <Send size={18} />, onClick: () => open({ kind: "pay" }) }}
        primary={{ label: "รับเงิน", icon: <HandCoins size={20} />, onClick: () => open({ kind: "receive" }) }}
      />
      {content()}

      {dialog?.kind === "receive" && <ReceiveMoney key={dialog.invoiceId ?? "any"} rows={owed ? [...owed.owed, ...owed.drafts] : undefined} invoiceId={dialog.invoiceId} way={dialog.way} canKeepBooks={canKeepBooks} state={booksState} onClose={close} onCreateInvoice={createInvoice} onOpenDocument={openInvoice} />}
      {dialog?.kind === "pay" && <PayMoney payeeId={dialog.payeeId} state={booksState} onClose={close} />}
      {dialog?.kind === "pick" && <PickDocument onClose={close} onPick={(start) => open({ kind: "edit", start })} />}
      {dialog?.kind === "edit" && <DocumentEditor key={dialog.invoice?.id ?? "new"} start={dialog.start} invoice={dialog.invoice} clients={clients ?? []} onClose={close} onSaved={openInvoice} />}
      {dialog?.kind === "open" && !docked && <DocumentPreview invoice={dialog.invoice} onEdit={() => open({ kind: "edit", invoice: dialog.invoice })} onClose={close} />}
    </PageShell>
  );
}
