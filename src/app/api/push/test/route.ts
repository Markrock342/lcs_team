import { getNeonAuthContext } from "@/lib/neon/auth";
import { sendPushToUser } from "@/lib/push-server";
import { queryNeon } from "@/lib/neon/server";
import { NextResponse } from "next/server";

export async function POST() {
  const auth = await getNeonAuthContext();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { rows: subs } = await queryNeon<{ endpoint: string; p256dh: string; auth: string }>(
    `SELECT endpoint,p256dh,auth FROM public.push_subscriptions WHERE user_id=$1`,
    [auth.context.userId],
  );

  if (!subs?.length) {
    return NextResponse.json(
      { error: "ยังไม่ได้เปิด Push — กดเปิดใน Settings ก่อน" },
      { status: 400 }
    );
  }

  const result = await sendPushToUser(subs, {
    title: "Limit Code Studio",
    body: "ทดสอบ Push — ถ้าเห็นข้อความนี้ แจ้งเตือนทำงานแล้ว",
    link: "/notifications",
  });

  if (!result.sent) return NextResponse.json({ error: result.configured
    ? "บริการ Push ยังส่งไม่สำเร็จ ลองปิดแล้วเปิด Push ใหม่ หากยังไม่ได้ให้แจ้งแอดมินตรวจคีย์และการเชื่อมต่อ"
    : "เซิร์ฟเวอร์ยังไม่ได้ตั้งค่า Push ครบ กรุณาแจ้งแอดมิน" }, { status: 502 });
  return NextResponse.json({ ok: true });
}
