import { getNeonAuthContext } from "@/lib/neon/auth";
import { isPushServiceEndpoint } from "@/lib/push-server";
import { withNeonTransaction } from "@/lib/neon/server";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const auth = await getNeonAuthContext();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const sub = (await request.json().catch(() => null)) as {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
  } | null;
  if (!isPushServiceEndpoint(sub?.endpoint) || typeof sub?.keys?.p256dh !== "string" || typeof sub.keys.auth !== "string") {
    return NextResponse.json({ error: "ข้อมูลอุปกรณ์รับแจ้งเตือนไม่ถูกต้อง" }, { status: 400 });
  }
  const { endpoint, keys } = sub;

  await withNeonTransaction(async (client) => {
    await client.query(
      `INSERT INTO public.push_subscriptions (user_id,endpoint,p256dh,auth)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (user_id,endpoint) DO UPDATE SET p256dh=EXCLUDED.p256dh, auth=EXCLUDED.auth`,
      [auth.context.userId, endpoint, keys.p256dh, keys.auth],
    );
    await client.query(`UPDATE public.profiles SET push_enabled=TRUE WHERE id=$1`, [auth.context.userId]);
  });

  return NextResponse.json({ ok: true });
}

export async function DELETE() {
  // บัญชีที่ถูกลดสิทธิ์ยังต้องปิดแจ้งเตือนของตัวเองได้
  const auth = await getNeonAuthContext({ allowGuest: true });
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  await withNeonTransaction(async (client) => {
    await client.query(`DELETE FROM public.push_subscriptions WHERE user_id=$1`, [auth.context.userId]);
    await client.query(`UPDATE public.profiles SET push_enabled=FALSE WHERE id=$1`, [auth.context.userId]);
  });

  return NextResponse.json({ ok: true });
}
