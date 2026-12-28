"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDownLeft, Check, FolderKanban, Handshake } from "lucide-react";
import { neonRequest } from "@/lib/neon/client";
import { useRole } from "@/components/RoleProvider";
import { formatBaht } from "@/lib/money";
import { Avatar, Card, CardHeader, EmptyState, ErrorState, StatusStamp } from "@/components/ui";
import { PageHeader, PageShell } from "@/components/mobile-ui";
import { ListSkeleton } from "@/components/Skeleton";
import { StageBar, StageLabel, countStages } from "@/components/StageRing";
import { WorkspaceBrief } from "@/components/workspace/WorkspaceBrief";
import { PressFeatureCard } from "@/components/PressFeatureCard";
import { SALES_STAGE_LABELS } from "@/lib/constants";
import { CLIENT_STATUS_LABELS } from "@/lib/constants";
import {
  accountingTransactionToEntry,
  computeOutstandingReceivables,
  filterAccountingByPeriod,
  summarizeAccounting,
} from "@/lib/finance";
import type { AccountingTransaction } from "@/lib/extras-types";
import type { Task, Client, Profile, SalesStage } from "@/lib/types";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import { shortDay } from "@/lib/thai-date";

const SHEET = "max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!";

function More({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link href={href} className="-mr-2 inline-flex min-h-11 min-w-11 items-center justify-center px-2 text-sm font-medium text-accent hover:underline lg:min-h-8">{children}</Link>;
}

function Row({ href, title, note, children }: { href: string; title: string; note: string; children: React.ReactNode }) {
  return (
    <li>
      <Link href={href} className="group flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-card-hover">
        <span className="min-w-0 flex-1"><span className="block truncate font-medium group-hover:text-accent">{title}</span><span className="block truncate text-sm text-muted">{note}</span></span>
        <span className="shrink-0">{children}</span>
      </Link>
    </li>
  );
}

export default function DashboardPage() {
  const { canViewFinance } = useRole();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [transactions, setTransactions] = useState<AccountingTransaction[]>([]);
  const [invoices, setInvoices] = useState<
    Array<{
      status: string;
      total_amount: number;
      document_type?: string | null;
      payments?: { amount: number }[] | null;
    }>
  >([]);
  const [deals, setDeals] = useState<
    Array<{
      id: string;
      title: string;
      value: number | null;
      stage: SalesStage;
      next_follow_up: string | null;
      client: { name: string } | null;
    }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  function money(value: number) {
    return formatBaht(value);
  }

  async function loadData() {
    setError(null);

    let core: { tasks: Task[]; clients: Client[] };
    let invoiceData: { invoices: typeof invoices } = { invoices: [] };
    let salesData: { deals: typeof deals };
    let accountingData: { transactions: AccountingTransaction[] } = { transactions: [] };
    try {
      [core, invoiceData, salesData, accountingData] = await Promise.all([
        neonRequest<{ tasks: Task[]; clients: Client[] }>("/api/neon/tasks", { cache: "no-store" }),
        canViewFinance
          ? neonRequest<{ invoices: typeof invoices }>("/api/neon/invoices", { cache: "no-store" })
          : Promise.resolve({ invoices: [] }),
        neonRequest<{ deals: typeof deals }>("/api/neon/sales", { cache: "no-store" }),
        canViewFinance
          ? neonRequest<{ transactions: AccountingTransaction[] }>("/api/neon/accounting", { cache: "no-store" })
          : Promise.resolve({ transactions: [] }),
      ]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "โหลดข้อมูลหลักไม่สำเร็จ");
      setLoading(false);
      return;
    }

    const profileData = await neonRequest<{ profiles: Profile[] }>(
      "/api/neon/profiles",
      { cache: "no-store" },
    );

    setTasks(core.tasks ?? []);
    setClients(core.clients ?? []);
    setProfiles(profileData.profiles ?? []);
    setTransactions(accountingData.transactions ?? []);
    setInvoices(invoiceData.invoices ?? []);
    setDeals(
      (salesData.deals ?? []).map((row) => ({
        id: row.id,
        title: row.title,
        value: row.value,
        stage: row.stage as SalesStage,
        next_follow_up: row.next_follow_up,
        client: row.client ?? null,
      }))
    );
    setLoading(false);
  }

  useEffect(() => {
    // Updates happen only after the remote requests resolve.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData();
    // loadData is intentionally recreated with the current finance permission.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canViewFinance]);

  const pending = tasks.filter((t) => t.status === "pending");
  const waiting = tasks.filter((t) => t.status === "waiting");
  const inProgress = tasks.filter((t) => t.status === "in_progress");
  const activeClients = clients.filter((c) => c.status === "active");
  const openTasks = tasks.filter((t) => t.status !== "done");
  const monthTransactions = filterAccountingByPeriod(transactions, "month");
  const financeSummary = summarizeAccounting(monthTransactions);
  const outstanding = computeOutstandingReceivables(invoices);
  const recentExpenses = monthTransactions
    .filter((t) => t.type === "expense")
    .slice(0, 4);
  const monthLabel = format(new Date(), "MMMM yyyy", { locale: th });

  const taskStatusMetrics = [
    { status: "pending" as const, value: pending.length + waiting.length },
    { status: "in_progress" as const, value: inProgress.length },
    { status: "review" as const, value: tasks.filter((t) => t.status === "review").length },
    { status: "done" as const, value: tasks.filter((t) => t.status === "done").length },
  ];

  const openDeals = deals.filter((d) => d.stage !== "won" && d.stage !== "lost");

  if (loading) return <PageShell><PageHeader title="ภาพรวม" /><Card className="p-4"><ListSkeleton rows={8} label="กำลังโหลดภาพรวม" /></Card></PageShell>;
  if (error) {
    return (
      <PageShell>
        <PageHeader title="ภาพรวม" />
        <ErrorState title="โหลดภาพรวมไม่สำเร็จ" description={error} onRetry={() => { setLoading(true); void loadData(); }} />
      </PageShell>
    );
  }

  return (
    <PageShell>
      <PageHeader
        title="ภาพรวม"
        description={`${openTasks.length} งานค้าง · ${activeClients.length} โปรเจกต์ที่กำลังทำ`}
        more={[
          { label: "แผนกขาย", icon: <Handshake size={17} />, href: "/sales" },
          ...(canViewFinance ? [{ label: "รับเงิน", icon: <ArrowDownLeft size={17} />, href: "/finance?income=1" }] : []),
        ]}
      />

      <Card className={`overflow-clip max-lg:-mt-4 max-lg:border-t-0! ${SHEET}`}>
        <CardHeader title="สถานะงานทั้งหมด" action={<More href="/tasks">ดูงาน</More>} />
        <div className="p-4">
          <StageBar counts={countStages(tasks)} />
          <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
            {taskStatusMetrics.toReversed().map(({ status, value }) => (
              <li key={status}><Link href={`/tasks?status=${status}`} className="inline-flex min-h-11 items-center gap-2 text-sm hover:text-accent lg:min-h-9"><StageLabel status={status} /><span className="font-semibold tabular-nums">{value}</span></Link></li>
            ))}
          </ul>
        </div>
      </Card>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2 lg:gap-6 2xl:grid-cols-3">
        <Card className={`overflow-clip ${SHEET}`}>
          <CardHeader title="งานที่ต้องทำ" description="เพิ่มล่าสุดอยู่บน" action={<More href="/tasks">ดูทั้งหมด</More>} />
          {openTasks.length > 0 ? (
            <ul className="divide-y divide-border">
              {openTasks.slice(0, 5).map((task) => (
                <Row key={task.id} href={`/tasks?open=${task.id}`} title={task.title} note={[task.client?.name ?? "ไม่ระบุโปรเจกต์", task.due_date && `กำหนดส่ง ${shortDay(task.due_date.slice(0, 10))}`].filter(Boolean).join(" · ")}><StageLabel status={task.status} className="text-sm" /></Row>
              ))}
            </ul>
          ) : <EmptyState icon={<Check size={26} />} title="ไม่มีงานค้าง" description="งานทั้งหมดเสร็จแล้ว" action={<More href="/tasks?create=1">สร้างงาน</More>} />}
        </Card>

        <Card className={`overflow-clip ${SHEET}`}>
          <CardHeader title="งานขายที่ต้องตาม" description={`${openDeals.length} ดีลที่ยังเปิดอยู่`} action={<More href="/sales">ดูดีล</More>} />
          {openDeals.length > 0 ? (
            <ul className="divide-y divide-border">
              {openDeals.slice(0, 5).map((deal) => (
                <Row key={deal.id} href="/sales" title={deal.title} note={`${deal.client?.name ?? "ยังไม่ผูกลูกค้า"}${deal.next_follow_up ? ` · นัด ${shortDay(deal.next_follow_up.slice(0, 10))}` : ""}`}><StatusStamp label={SALES_STAGE_LABELS[deal.stage]} /></Row>
              ))}
            </ul>
          ) : <EmptyState icon={<Handshake size={26} />} title="ยังไม่มีดีลที่กำลังคุย" description="เพิ่มดีลเพื่อเริ่มติดตามงานขาย" action={<More href="/sales">เพิ่มดีล</More>} />}
        </Card>

        {canViewFinance && (
          <Card className={`overflow-clip ${SHEET}`}>
            <CardHeader title={`การเงิน ${monthLabel}`} action={<More href="/finance">ดูการเงิน</More>} />
            <dl className="divide-y divide-border">
              {[["ค้างรับทั้งหมด", outstanding], ["เงินเข้าเดือนนี้", financeSummary.income], ["เงินออกเดือนนี้", financeSummary.expense], ["เข้ากองกลาง", financeSummary.fund]].map(([label, value], index) => (
                <div key={label} className="flex min-h-12 items-center justify-between gap-4 px-4 py-2"><dt className={index ? "text-muted" : "font-medium"}>{label}</dt><dd className={`tabular-nums ${index ? "" : "text-xl font-semibold"}`}>{money(Number(value))}</dd></div>
              ))}
            </dl>
            <h3 className="border-y border-border bg-surface-soft px-4 py-1.5 text-sm font-medium text-muted">รายจ่ายล่าสุด</h3>
            {recentExpenses.length > 0 ? (
              <ul className="divide-y divide-border">
                {recentExpenses.map((transaction) => {
                  const entry = accountingTransactionToEntry(transaction);
                  return <Row key={transaction.id} href="/finance?tab=ledger" title={entry.title} note={entry.subtitle}><span className="tabular-nums">{money(entry.amount)}</span></Row>;
                })}
              </ul>
            ) : <p className="px-4 py-6 text-center text-sm text-muted">ยังไม่มีรายจ่ายเดือนนี้</p>}
          </Card>
        )}

        <Card className={`overflow-clip ${SHEET}`}>
          <CardHeader title="ทีมงาน" action={<More href="/team">ดูทั้งหมด</More>} />
          <ul className="divide-y divide-border">
            {profiles.map((member) => (
              <li key={member.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
                <Avatar name={member.display_name} src={member.avatar_url} size="sm" />
                <span className="min-w-0 flex-1 truncate font-medium">{member.display_name}</span>
                <span className="text-sm tabular-nums text-muted">{tasks.filter((task) => task.assigned_to === member.id && task.status !== "done").length} งานค้าง</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className={`overflow-clip ${SHEET}`}>
          <CardHeader title="โปรเจกต์ล่าสุด" action={<More href="/clients">ดูทั้งหมด</More>} />
          {clients.length > 0 ? (
            <ul className="divide-y divide-border">
              {clients.slice(0, 5).map((client) => <Row key={client.id} href={`/clients/${client.id}`} title={client.name} note={client.contact_name ?? ""}><StatusStamp label={CLIENT_STATUS_LABELS[client.status]} /></Row>)}
            </ul>
          ) : <EmptyState icon={<FolderKanban size={26} />} title="ยังไม่มีโปรเจกต์" description="เพิ่มโปรเจกต์เพื่อผูกงานและเอกสารเข้าด้วยกัน" action={<More href="/clients?create=1">เพิ่มโปรเจกต์</More>} />}
        </Card>
      </div>

      <WorkspaceBrief />
      <PressFeatureCard />
    </PageShell>
  );
}
