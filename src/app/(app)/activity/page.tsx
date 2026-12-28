"use client";

import { Bot, History } from "lucide-react";
import { PageHeader, PageShell } from "@/components/mobile-ui";
import { ListSkeleton } from "@/components/Skeleton";
import { Avatar, Card, EmptyState, ErrorState } from "@/components/ui";
import { clock, dayLabel } from "@/lib/chat/messages";
import { useData } from "@/lib/data/use-data";
import { ACTIVITY_ACTION_LABELS, type ActivityLog } from "@/lib/extras-types";

const ENTITY_LABELS: Record<string, string> = {
  task: "งาน",
  client: "โปรเจกต์",
  invoice: "เอกสาร",
  task_template: "เทมเพลต",
  profile: "สมาชิก",
  transaction: "รายการเงิน",
  accounting_transaction: "รายการเงิน",
  payout: "รายการจ่ายเงิน",
  sales_deal: "ดีล",
  sales_prospect: "รายชื่อเป้าหมาย",
  channel: "ห้องแชท",
  message: "ข้อความ",
  client_file: "ไฟล์โปรเจกต์",
  time_entry: "เวลาทำงาน",
};

export default function ActivityPage() {
  const { data, error, loading, reload } = useData<{ activities: ActivityLog[] }>("/api/neon/activity?limit=100");
  const days = new Map<string, ActivityLog[]>();
  for (const log of data?.activities ?? []) {
    const day = dayLabel(log.created_at);
    days.set(day, [...(days.get(day) ?? []), log]);
  }
  return (
    <PageShell>
      <PageHeader title="ประวัติการใช้งาน" description="100 รายการล่าสุดของทีม" />
      {loading ? <Card className="p-4"><ListSkeleton rows={8} label="กำลังโหลดประวัติการใช้งาน" /></Card>
        : error && !data ? <ErrorState title="โหลดประวัติไม่สำเร็จ" description={error.message} onRetry={() => void reload()} />
          : !days.size ? <EmptyState icon={<History size={26} />} title="ยังไม่มีประวัติ" description="เมื่อทีมเริ่มแก้งานหรือข้อมูล รายการจะแสดงที่นี่" />
            : (
              <Card className="overflow-clip max-lg:-mx-4 max-lg:-mt-4 max-lg:rounded-none! max-lg:border-x-0! max-lg:border-t-0!">
                {[...days].map(([day, logs]) => (
                  <section key={day} aria-label={day}>
                    <h2 className="border-b border-border bg-surface-soft px-4 py-1.5 text-sm font-medium text-muted">{day}</h2>
                    <ul className="divide-y divide-border border-b border-border">
                      {logs.map((log) => (
                        <li key={log.id} className="flex min-h-14 items-center gap-3 px-4 py-2 lg:grid lg:min-h-12 lg:grid-cols-[1.75rem_12rem_11rem_minmax(0,1fr)_auto] lg:gap-4">
                          {log.user ? <Avatar name={log.user.display_name} src={log.user.avatar_url} size="sm" /> : <span className="flex size-7 items-center justify-center rounded-full bg-surface-soft text-muted"><Bot size={15} aria-hidden /></span>}
                          <div className="min-w-0 flex-1 lg:contents">
                            <span className="truncate font-medium max-lg:block">{log.user?.display_name ?? "ระบบ"}</span>
                            <span className="text-sm text-muted">{ACTIVITY_ACTION_LABELS[log.action] ?? log.action}{ENTITY_LABELS[log.entity_type] ?? "ข้อมูล"}{" "}</span>
                            <span className="min-w-0 truncate text-sm lg:text-base">{log.entity_title}</span>
                          </div>
                          <time dateTime={log.created_at} className="shrink-0 text-sm tabular-nums text-muted">{clock(log.created_at)}</time>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </Card>
            )}
    </PageShell>
  );
}
