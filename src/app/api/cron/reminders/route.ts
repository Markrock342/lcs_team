import { thaiDay } from "@/lib/thai-date";
import { requireNeonPermission } from "@/lib/neon/auth";
import { deliverNotifications } from "@/lib/notification-server";
import { buildTaskDeadlineNotifications } from "@/lib/task-deadline-reminders";
import { differenceInCalendarDays, parseISO, startOfDay } from "date-fns";
import { NextResponse } from "next/server";
import { queryNeon } from "@/lib/neon/server";

function isAuthorized(request: Request): boolean {
  const secret =
    process.env.CRON_SECRET?.trim() ||
    process.env.NOTIFICATION_DISPATCH_SECRET?.trim();
  const auth = request.headers.get("authorization");
  if (secret && auth === `Bearer ${secret}`) return true;
  return false;
}

export async function GET(request: Request) {
  const cronAuth = isAuthorized(request);
  if (!cronAuth) {
    const auth = await requireNeonPermission("manage_team");
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const todayKey = thaiDay();
  const today = parseISO(todayKey);
  const { rows: tasks } = await queryNeon<{
    id: string; title: string; due_date: string; assigned_to: string | null;
    created_by: string | null; status: string; updated_at: Date;
  }>(`SELECT id, title, due_date, assigned_to, created_by, status, updated_at
      FROM public.tasks WHERE status <> 'done' AND due_date IS NOT NULL`);

  const notifications = buildTaskDeadlineNotifications(tasks ?? [], today);

  const { rows: invoices } = await queryNeon<{
    id: string; title: string; due_date: string | null; status: string;
    created_by: string | null; client_id: string | null;
  }>(`SELECT id, title, due_date, status, created_by, client_id
      FROM public.invoices
      WHERE status IN ('sent', 'partial', 'overdue') AND COALESCE(document_type, 'invoice') = 'invoice'`);

  for (const invoice of invoices ?? []) {
    if (!invoice.due_date || !invoice.created_by) continue;
    const days = differenceInCalendarDays(startOfDay(parseISO(invoice.due_date)), today);
    if (days > 3) continue;
    notifications.push({
      userId: invoice.created_by,
      title: days < 0 ? "ใบแจ้งหนี้เลยกำหนด" : "ใบแจ้งหนี้ใกล้ครบ",
      body: invoice.title,
      link: `/finance?receive=${invoice.id}`,
      sourceType: `${days < 0 ? "invoice_overdue" : "invoice_due"}:${todayKey}`,
      sourceId: invoice.id,
      kind: "invoice",
    });
  }

  const { rows: prospects } = await queryNeon<{
    id: string; name: string; owner_id: string | null; updated_at: Date;
    status: string; next_follow_up: string | null;
  }>(`SELECT id, name, owner_id, updated_at, status, next_follow_up
      FROM public.sales_prospects
      WHERE status IN ('new', 'assigned', 'contacted', 'interested')`);

  for (const prospect of prospects ?? []) {
    if (!prospect.owner_id || !prospect.updated_at) continue;
    const idle = differenceInCalendarDays(today, parseISO(thaiDay(new Date(prospect.updated_at))));
    const due = prospect.next_follow_up
      ? differenceInCalendarDays(startOfDay(parseISO(prospect.next_follow_up)), today)
      : null;
    if (idle < 3 && (due == null || due > 0)) continue;
    notifications.push({
      userId: prospect.owner_id,
      title: due != null && due <= 0 ? "ถึงเวลานัดติดตาม" : "รายชื่อไม่มีความเคลื่อนไหว",
      body: prospect.name,
      link: `/sales?view=prospects&open=${prospect.id}`,
      sourceType: `${due != null && due <= 0 ? "prospect_followup" : "prospect_stale"}:${todayKey}`,
      sourceId: prospect.id,
      kind: "sales",
    });
  }

  const result = await deliverNotifications(notifications);

  return NextResponse.json({
    checked: tasks?.length ?? 0,
    candidates: notifications.length,
    inserted: result.inserted,
    pushed: result.pushed,
  });
}
