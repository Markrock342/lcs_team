import { NextResponse } from "next/server";
import { getNeonAuthContext } from "@/lib/neon/auth";
import { queryNeon } from "@/lib/neon/server";
import { hasPermission } from "@/lib/permissions";
import { internalLink } from "@/lib/internal-link";
import { dayDiff, thaiDay } from "@/lib/thai-date";
import type { FollowUp } from "@/lib/tasks/today";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type QueueRow = {
  deals: Array<{ id: string; title: string; next_follow_up: string }>;
  prospects: Array<{ id: string; name: string; next_follow_up: string }>;
  invoices: Array<{ id: string; title: string; status: string; due_date: string }>;
  notifications: Array<{ id: string; title: string; body: string | null; link: string | null }>;
  channels: Array<{ id: string; name: string; kind: string | null; dm_name: string | null; unread_count: number }>;
};

export async function GET() {
  try {
    const auth = await getNeonAuthContext();
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
    const userId = auth.context.userId;
    const role = auth.context.profile.role;
    const today = thaiDay();

    const { rows } = await queryNeon<QueueRow>(`
      SELECT
        COALESCE((
          SELECT jsonb_agg(to_jsonb(item) ORDER BY item.next_follow_up ASC)
          FROM (
            SELECT id, title, next_follow_up
            FROM public.sales_deals
            WHERE $2::boolean AND next_follow_up IS NOT NULL
              AND next_follow_up <= $4::date
              AND stage NOT IN ('won', 'lost')
            ORDER BY next_follow_up ASC, updated_at DESC
            LIMIT 30
          ) item
        ), '[]'::jsonb) AS deals,
        COALESCE((
          SELECT jsonb_agg(to_jsonb(item) ORDER BY item.next_follow_up ASC)
          FROM (
            SELECT id, name, next_follow_up
            FROM public.sales_prospects
            WHERE $2::boolean AND next_follow_up IS NOT NULL
              AND next_follow_up <= $4::date
              AND status NOT IN ('converted', 'not_interested')
            ORDER BY next_follow_up ASC, updated_at DESC
            LIMIT 30
          ) item
        ), '[]'::jsonb) AS prospects,
        COALESCE((
          SELECT jsonb_agg(to_jsonb(item) ORDER BY item.due_date ASC)
          FROM (
            SELECT id, title, status, due_date
            FROM public.invoices
            WHERE $3::boolean AND status IN ('sent', 'partial', 'overdue')
              AND COALESCE(document_type, 'invoice') = 'invoice'
              AND due_date IS NOT NULL
              AND due_date <= $4::date + 3
            ORDER BY due_date ASC, updated_at DESC
            LIMIT 30
          ) item
        ), '[]'::jsonb) AS invoices,
        COALESCE((
          SELECT jsonb_agg(to_jsonb(item) ORDER BY item.created_at DESC)
          FROM (
            SELECT id, title, body, link, created_at
            FROM public.notifications n
            WHERE user_id = $1 AND read = FALSE
              -- แชทมีแถวของห้องอยู่แล้ว และงานอยู่ในรายการงานของฉัน ยกเว้นคนเรียกหาในเธรดซึ่งไม่นับในห้อง
              AND (COALESCE(link, '') !~ '^/(chat|tasks)' OR EXISTS (
                SELECT 1 FROM public.messages tm
                WHERE n.source_type = 'message' AND tm.id::text = n.source_id::text
                  AND tm.thread_id IS NOT NULL AND $1::uuid = ANY(tm.mentioned_ids)
              ))
            ORDER BY created_at DESC
            LIMIT 8
          ) item
        ), '[]'::jsonb) AS notifications,
        COALESCE((
          SELECT jsonb_agg(to_jsonb(item) ORDER BY item.created_at)
          FROM (
            SELECT c.id, c.name, c.kind, c.created_at,
              CASE WHEN COALESCE(c.kind, 'channel') = 'dm' THEN (
                SELECT p.display_name
                FROM public.channel_members member
                JOIN public.profiles p ON p.id = member.user_id
                WHERE member.channel_id = c.id AND member.user_id <> $1
                LIMIT 1
              ) ELSE NULL END AS dm_name,
              count(m.id)::int AS unread_count
            FROM public.channels c
            LEFT JOIN public.channel_reads cr ON cr.channel_id = c.id AND cr.user_id = $1
            LEFT JOIN public.messages m ON m.channel_id = c.id AND m.sender_id <> $1
              AND m.deleted_at IS NULL AND m.thread_id IS NULL
              AND (cr.last_read_at IS NULL OR m.created_at > cr.last_read_at)
            WHERE COALESCE(c.kind, 'channel') <> 'dm' OR c.created_by = $1 OR EXISTS (
              SELECT 1 FROM public.channel_members access_member
              WHERE access_member.channel_id = c.id AND access_member.user_id = $1
            )
            GROUP BY c.id
            HAVING count(m.id) > 0
            ORDER BY c.created_at
            LIMIT 30
          ) item
        ), '[]'::jsonb) AS channels
    `, [userId, hasPermission(role, "manage_clients"), hasPermission(role, "manage_invoices"), today]);

    const queue = rows[0];
    if (!queue) throw new Error("Today queue query returned no rows");
    const items: FollowUp[] = [];
    const when = (day: string) => (day < today ? `เลยนัด ${dayDiff(day, today)} วัน` : "นัดวันนี้");

    for (const channel of queue.channels) {
      const title = channel.kind === "dm" ? (channel.dm_name ?? "ข้อความส่วนตัว") : channel.name.replace(/^#/, "");
      items.push({ id: `chat-${channel.id}`, kind: "chat", title, detail: `${channel.unread_count} ข้อความยังไม่อ่าน`, href: `/chat?channel=${encodeURIComponent(channel.id)}`, action: "อ่าน", late: false });
    }
    for (const deal of queue.deals) {
      const day = deal.next_follow_up.slice(0, 10);
      items.push({ id: `deal-${deal.id}`, kind: "deal", title: deal.title, detail: `ติดตามดีล · ${when(day)}`, href: "/sales?view=today", action: "ติดตาม", late: day < today });
    }
    for (const prospect of queue.prospects) {
      const day = prospect.next_follow_up.slice(0, 10);
      items.push({ id: `p-${prospect.id}`, kind: "prospect", title: prospect.name, detail: `ติดตามลูกค้า · ${when(day)}`, href: `/sales?view=prospects&open=${prospect.id}`, action: "โทร", late: day < today });
    }
    for (const invoice of queue.invoices) {
      const day = invoice.due_date.slice(0, 10);
      const left = dayDiff(today, day);
      items.push({ id: `inv-${invoice.id}`, kind: "invoice", title: invoice.title, detail: left < 0 ? `ลูกค้าค้างจ่ายเกินกำหนด ${-left} วัน` : left === 0 ? "ลูกค้าต้องจ่ายวันนี้" : `ลูกค้าต้องจ่ายใน ${left} วัน`, href: `/finance?receive=${invoice.id}`, action: "รับเงิน", late: left < 0 });
    }
    for (const notification of queue.notifications) {
      items.push({ id: `n-${notification.id}`, kind: "notice", title: notification.title, detail: notification.body ?? "ยังไม่ได้อ่าน", href: internalLink(notification.link) ?? "/notifications", action: "เปิด", late: false });
    }

    return NextResponse.json(
      { items },
      { headers: { "Cache-Control": "private, no-store", "Server-Timing": "today-queue;desc=single-auth-single-query" } },
    );
  } catch (error) {
    console.error("[neon/today]", error);
    return NextResponse.json({ error: "โหลดรายการวันนี้ไม่สำเร็จ" }, { status: 500 });
  }
}
