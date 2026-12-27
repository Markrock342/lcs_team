import { getNeonAuthContext } from "@/lib/neon/auth";
import {
  isDispatchAuthorized,
  processChatMessageNotifications,
} from "@/lib/notification-chat";
import { NextResponse } from "next/server";
import { queryNeon } from "@/lib/neon/server";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  const messageId = body.messageId as string | undefined;
  if (!messageId) {
    return NextResponse.json({ error: "messageId required" }, { status: 400 });
  }

  const fromDispatch = isDispatchAuthorized(request);
  if (!fromDispatch) {
    const auth = await getNeonAuthContext();
    if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

    const { rows } = await queryNeon<{ sender_id: string }>(
      `SELECT sender_id FROM public.messages WHERE id = $1 LIMIT 1`, [messageId]
    );
    const msg = rows[0];

    if (!msg || msg.sender_id !== auth.context.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  const result = await processChatMessageNotifications(messageId);
  return NextResponse.json({ ok: true, ...result });
}
