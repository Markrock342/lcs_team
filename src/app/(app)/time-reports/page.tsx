"use client";

import { useState } from "react";
import { Clock3, Download } from "lucide-react";
import { PageHeader, PageShell, SegmentedTabs } from "@/components/mobile-ui";
import { ListSkeleton } from "@/components/Skeleton";
import { Avatar, Card, CardHeader, EmptyState, ErrorState } from "@/components/ui";
import { exportToCSV } from "@/lib/activity";
import { useData } from "@/lib/data/use-data";
import type { TimeEntry } from "@/lib/extras-types";
import { aggregateByClient, aggregateByUser, filterEntriesByPeriod, formatMinutes, sumTimeEntries } from "@/lib/time-reports";
import type { Profile, Task } from "@/lib/types";

const PERIODS = [{ key: "month", label: "เดือนนี้" }, { key: "year", label: "ปีนี้" }, { key: "all", label: "ทั้งหมด" }] as const;

function Bars({ title, rows }: { title: string; rows: { id: string; name: string; minutes: number; avatar?: boolean }[] }) {
  const top = Math.max(1, ...rows.map((row) => row.minutes));
  return (
    <Card className="overflow-clip max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!">
      <CardHeader title={title} />
      <ul className="divide-y divide-border">
        {rows.map((row) => (
          <li key={row.id} className="flex min-h-14 items-center gap-3 px-4 py-2">
            {row.avatar && <Avatar name={row.name} size="sm" />}
            <div className="min-w-0 flex-1">
              <p className="flex justify-between gap-3"><span className="truncate font-medium">{row.name}</span><span className="shrink-0 tabular-nums">{formatMinutes(row.minutes)}</span></p>
              <span aria-hidden className="mt-1 block h-2 rounded-r bg-surface-raised"><span className="block h-full rounded-r bg-accent" style={{ width: `${(row.minutes / top) * 100}%` }} /></span>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function TimeReportsPage() {
  const times = useData<{ entries: TimeEntry[] }>("/api/neon/time-entries");
  const work = useData<{ tasks: Task[] }>("/api/neon/tasks");
  const team = useData<{ profiles: Profile[] }>("/api/neon/profiles");
  const [period, setPeriod] = useState<(typeof PERIODS)[number]["key"]>("month");
  const all = [times, work, team];
  const failed = all.find((item) => item.error && !item.data);
  const entries = filterEntriesByPeriod(times.data?.entries ?? [], period);
  const byUser = aggregateByUser(entries, team.data?.profiles ?? []);
  const byClient = aggregateByClient(entries, (work.data?.tasks ?? []).map((task) => ({ id: task.id, client_id: task.client_id, title: task.title, client: task.client ? { name: task.client.name } : null })));
  const exportCsv = () => exportToCSV("time-report.csv", ["สมาชิก", "นาที", "ชั่วโมง"], byUser.map((row) => [row.userName, String(row.totalMinutes), (row.totalMinutes / 60).toFixed(1)]));

  return (
    <PageShell>
      <PageHeader
        title="รายงานเวลา"
        description={times.data ? `รวม ${formatMinutes(sumTimeEntries(entries))} จาก ${entries.length} รายการ` : undefined}
        tabs={<SegmentedTabs label="ช่วงเวลา" active={period} onChange={setPeriod} tabs={[...PERIODS]} />}
        more={byUser.length ? [{ label: "ส่งออก CSV", icon: <Download size={17} />, onClick: exportCsv }] : []}
      />
      {failed ? <ErrorState title="โหลดรายงานไม่สำเร็จ" description={failed.error?.message} onRetry={() => all.forEach((item) => void item.reload())} />
        : all.some((item) => item.loading) ? <Card className="p-4"><ListSkeleton rows={6} label="กำลังสรุปเวลาทำงาน" /></Card>
          : !entries.length ? <EmptyState icon={<Clock3 size={26} />} title="ยังไม่มีเวลาที่บันทึกในช่วงนี้" description="ลองเลือกช่วงเวลาที่กว้างขึ้น" />
            : (
              <div className="grid items-start gap-4 max-lg:-mt-4 lg:grid-cols-2 lg:gap-6">
                <Bars title="ตามสมาชิก" rows={byUser.map((row) => ({ id: row.userId, name: row.userName, minutes: row.totalMinutes, avatar: true }))} />
                <Bars title="ตามโปรเจกต์" rows={byClient.map((row) => ({ id: row.clientId, name: row.clientName, minutes: row.totalMinutes }))} />
              </div>
            )}
    </PageShell>
  );
}
