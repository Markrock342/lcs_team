import { getNeonAuthContext } from "@/lib/neon/auth";
import { deliverNotifications } from "@/lib/notification-server";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const auth = await getNeonAuthContext();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json();
  const notifications = body.notifications as
    | {
        userId: string;
        title: string;
        body: string;
        link?: string;
        sourceType?: string;
        sourceId?: string;
        kind?: "chat" | "mention" | "task" | "system" | "sales" | "invoice";
      }[]
    | undefined;

  if (!Array.isArray(notifications) || notifications.length === 0) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  if (notifications.length > 50) {
    return NextResponse.json({ error: "Too many notifications" }, { status: 400 });
  }

  const valid = notifications.filter((n) => n.userId && n.title);
  if (!valid.length) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const result = await deliverNotifications(
    valid.map((n) => ({
      userId: n.userId,
      title: n.title,
      body: n.body ?? "",
      link: n.link,
      sourceType: n.sourceType,
      sourceId: n.sourceId,
      kind: n.kind,
    }))
  );

  return NextResponse.json({ ok: true, ...result });
}
