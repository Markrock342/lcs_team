import { getNeonAuthContext } from "@/lib/neon/auth";
import { deliverNotifications } from "@/lib/notification-server";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const auth = await getNeonAuthContext();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const body = await request.json();
  const { userId, title, body: msgBody, link, sourceType, sourceId, kind } =
    body;

  if (!userId || !title) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const result = await deliverNotifications([
    {
      userId,
      title,
      body: msgBody ?? "",
      link,
      sourceType,
      sourceId,
      kind,
    },
  ]);

  return NextResponse.json({ ok: true, ...result });
}
