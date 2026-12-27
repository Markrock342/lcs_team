import { createClient } from "@/lib/supabase/server";
import { hasPermission, type Permission } from "@/lib/permissions";
import { queryNeon } from "@/lib/neon/server";
import { profileColumns } from "@/lib/neon/columns";
import type { Profile } from "@/lib/types";

type NeonAuthContext = {
  userId: string;
  profile: Profile;
};

async function loadProfile(userId: string) {
  const { rows } = await queryNeon<Profile>(
    `SELECT ${profileColumns("p", ["theme"])} FROM public.profiles p WHERE p.id = $1 LIMIT 1`,
    [userId]
  );
  return rows[0] ?? null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** อ่านรหัสผู้ใช้จาก token โดยยังไม่ถือว่าเชื่อถือได้ ใช้แค่เริ่มโหลดล่วงหน้า */
function unverifiedUserId(token: string | undefined) {
  try {
    const payload = JSON.parse(Buffer.from(token?.split(".")[1] ?? "", "base64url").toString("utf8")) as { sub?: unknown };
    return typeof payload.sub === "string" && UUID_RE.test(payload.sub) ? payload.sub : null;
  } catch {
    return null;
  }
}

/**
 * ยืนยันตัวตนแล้วคืนโปรไฟล์ — guest ถูกปฏิเสธเป็นค่าเริ่มต้น
 * จุดที่ guest ใช้ได้ (โปรไฟล์ตัวเอง · หน้ารอสิทธิ์) ต้องระบุ allowGuest เอง
 */
export async function getNeonAuthContext(options: { allowGuest?: boolean } = {}): Promise<
  { ok: true; context: NeonAuthContext } | { ok: false; status: 401 | 403 | 503; error: string }
> {
  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, status: 503, error: "ยังไม่ได้ตั้งค่า Supabase" };
  }

  // โหลดโปรไฟล์ขนานกับการยืนยันตัวตน แล้วใช้ผลเฉพาะเมื่อรหัสตรงกับที่ยืนยันแล้ว
  const { data: sessionData } = await supabase.auth.getSession();
  const guessedId = unverifiedUserId(sessionData.session?.access_token);
  const early = guessedId ? loadProfile(guessedId).catch(() => undefined) : undefined;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, status: 401, error: "Unauthorized" };

  const earlyProfile = guessedId === user.id ? await early : undefined;
  const profile = earlyProfile === undefined ? await loadProfile(user.id) : earlyProfile;
  if (!profile) {
    return { ok: false, status: 403, error: "ไม่พบโปรไฟล์สมาชิกใน Neon" };
  }

  if (profile.account_type === "BOT") return { ok: false, status: 403, error: "บัญชี Bot ไม่สามารถเข้าสู่ระบบแบบสมาชิกได้" };
  if (profile.role === "guest" && !options.allowGuest) {
    return { ok: false, status: 403, error: "บัญชีนี้ยังไม่ได้รับสิทธิ์ใช้งาน กรุณารอผู้ดูแลอนุมัติ" };
  }
  return { ok: true, context: { userId: user.id, profile } };
}

export async function requireNeonPermission(permission: Permission) {
  const result = await getNeonAuthContext();
  if (!result.ok) return result;
  if (!hasPermission(result.context.profile.role, permission)) {
    return { ok: false as const, status: 403 as const, error: "ไม่มีสิทธิ์ดำเนินการ" };
  }
  return result;
}

/** สมาชิกทีมทุกบทบาท (guest ถูกกันแล้วใน getNeonAuthContext) */
export async function requireNeonEditor() {
  return getNeonAuthContext();
}
