"use client";

import { useState } from "react";
import Link from "next/link";
import { AtSign, Bell, Check, CheckCheck, CheckSquare, Handshake, MessageCircle, Receipt, Settings, type LucideIcon } from "lucide-react";
import { useNotifications } from "@/components/NotificationProvider";
import { PageHeader, PageShell, SegmentedTabs } from "@/components/mobile-ui";
import { ListSkeleton } from "@/components/Skeleton";
import { Card, EmptyState, ErrorState } from "@/components/ui";
import { clock, dayLabel } from "@/lib/chat/messages";
import type { AppNotification } from "@/lib/extras-types";
import { inboxActionsFor } from "@/lib/inbox-actions";
import { inferNotificationKind, type NotificationKind } from "@/lib/notifications";

const KINDS: Record<NotificationKind, { icon: LucideIcon; label: string }> = {
  chat: { icon: MessageCircle, label: "แชท" },
  mention: { icon: AtSign, label: "กล่าวถึง" },
  task: { icon: CheckSquare, label: "งาน" },
  system: { icon: Bell, label: "ระบบ" },
  sales: { icon: Handshake, label: "ขาย" },
  invoice: { icon: Receipt, label: "เอกสาร" },
};
const FILTERS = [["all", "ทั้งหมด"], ["unread", "ยังไม่อ่าน"], ["chat", "ข้อความ"], ["mention", "กล่าวถึงคุณ"]] as const;
type Filter = (typeof FILTERS)[number][0];

function Item({ item, onRead }: { item: AppNotification; onRead: (done?: boolean) => void }) {
  const kind = inferNotificationKind(item.title, item.link);
  const { icon: Icon, label } = KINDS[kind];
  const href = item.link ?? (kind === "system" ? undefined : inboxActionsFor(item)[0].href);
  const fresh = !item.read && !item.done_at;
  const row = "group flex min-h-14 min-w-0 flex-1 touch-manipulation items-center gap-3 py-2 pl-4 text-left";
  const content = (
    <>
      {/* จุดหน้าแถวบอกว่ายังไม่อ่าน ไอคอนบอกแค่ชนิด */}
      <span className="-ml-2 -mr-1.5 flex w-2 shrink-0">{fresh && <span className="size-2 rounded-full bg-accent"><span className="sr-only">ยังไม่อ่าน</span></span>}</span>
      <Icon size={19} aria-hidden className="shrink-0 text-muted" />
      <span className="min-w-0 flex-1 xl:flex xl:items-baseline xl:gap-3">
        <span className={`block truncate group-hover:text-accent xl:max-w-[45%] xl:shrink-0 ${fresh ? "font-medium" : ""}`}>{item.title}</span>
        {item.body && <span className="min-w-0 text-sm text-muted max-xl:line-clamp-2 xl:block xl:truncate">{item.body}</span>}
      </span>
      <span className="w-20 shrink-0 text-sm text-muted max-lg:sr-only">{label}</span>
      <time dateTime={item.created_at} className="shrink-0 text-sm tabular-nums text-muted">{clock(item.created_at)}</time>
    </>
  );
  return (
    <li className={`flex items-center pr-1 hover:bg-card-hover ${fresh ? "" : "text-muted"}`}>
      {href
        ? <Link href={href} onClick={() => onRead()} className={row}>{content}</Link>
        : <button type="button" onClick={() => onRead()} className={row}>{content}</button>}
      <button
        type="button"
        disabled={Boolean(item.done_at)}
        onClick={() => onRead(true)}
        aria-label={item.done_at ? `เสร็จแล้ว ${item.title}` : `ทำเครื่องหมายว่าเสร็จ ${item.title}`}
        title={item.done_at ? "เสร็จแล้ว" : "ทำเครื่องหมายว่าเสร็จ"}
        className={`flex size-11 shrink-0 items-center justify-center rounded-lg ${item.done_at ? "text-(--status-green-fg)" : "text-muted hover:bg-accent-soft hover:text-accent"}`}
      >
        {item.done_at ? <CheckCheck size={18} aria-hidden /> : <Check size={18} aria-hidden />}
      </button>
    </li>
  );
}

export default function NotificationsPage() {
  const { items, unreadCount, loading, error, refresh, markRead, markAllRead } = useNotifications();
  const [filter, setFilter] = useState<Filter>("all");
  const visible = items.filter((item) => filter === "all" || (filter === "unread" ? !item.read : inferNotificationKind(item.title, item.link) === filter));
  const days = new Map<string, AppNotification[]>();
  for (const item of visible) {
    const day = dayLabel(item.created_at);
    days.set(day, [...(days.get(day) ?? []), item]);
  }

  return (
    <PageShell>
      <PageHeader
        title="การแจ้งเตือน"
        description={loading ? undefined : unreadCount > 0 ? `ยังไม่อ่าน ${unreadCount} รายการ` : "อ่านครบแล้ว"}
        tabs={<SegmentedTabs label="กรองการแจ้งเตือน" active={filter} onChange={setFilter} tabs={FILTERS.map(([key, label]) => ({ key, label, count: key === "unread" ? unreadCount || undefined : undefined }))} />}
        more={[
          ...(unreadCount > 0 ? [{ label: "อ่านทั้งหมด", icon: <CheckCheck size={17} />, onClick: () => void markAllRead().catch(() => {}) }] : []),
          { label: "ตั้งค่าการแจ้งเตือน", icon: <Settings size={17} />, href: "/settings?section=notify" },
        ]}
      />
      {error && items.length > 0 && <p role="status" className="rounded-lg bg-(--status-amber-bg) p-3 text-sm text-(--status-amber-fg)">{error}</p>}
      {loading ? <Card className="p-4"><ListSkeleton rows={8} label="กำลังโหลดการแจ้งเตือน" /></Card>
        : error && !items.length ? <ErrorState description={error} onRetry={() => void refresh()} />
          : (
            <Card className="overflow-clip max-lg:-mx-4 max-lg:-mt-4 max-lg:rounded-none! max-lg:border-x-0! max-lg:border-t-0!">
              {[...days].map(([day, list]) => (
                <section key={day} aria-label={day}>
                  <h2 className="border-b border-border bg-surface-soft px-4 py-1.5 text-sm font-medium text-muted">{day}</h2>
                  <ul className="divide-y divide-border border-b border-border">
                    {list.map((item) => <Item key={item.id} item={item} onRead={(done) => void markRead(item.id, done).catch(() => {})} />)}
                  </ul>
                </section>
              ))}
              {!visible.length && <EmptyState icon={<Bell size={26} />} title={filter === "all" ? "ยังไม่มีการแจ้งเตือน" : "ไม่มีรายการในตัวกรองนี้"} description="ข้อความ งาน และการกล่าวถึงใหม่จะแสดงที่นี่" />}
            </Card>
          )}
    </PageShell>
  );
}
