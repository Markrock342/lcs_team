import { hasPermission } from "@/lib/permissions";
import type { TeamRole } from "@/lib/types";

/** คอลัมน์โปรไฟล์ที่คนในทีมเห็นได้ — ไม่มีเลขบัญชีธนาคารและค่าตั้งส่วนตัว */
const BASE_COLUMNS = ["id", "username", "display_name", "role", "display_roles", "avatar_url", "last_seen_at", "created_at"];
/** คอลัมน์ที่เพิ่มทีหลัง อ่านผ่าน jsonb เพื่อไม่ล้มเมื่อ DB ยังไม่มี */
const OPTIONAL_COLUMNS = ["account_type", "bot_description", "custom_tags"];

export const PROFILE_SETTING_COLUMNS = ["notify_chat", "notify_mentions", "notify_tasks", "push_enabled", "theme"];
export const PROFILE_BANK_COLUMNS = ["bank_name", "bank_account_number", "bank_account_name"];

/** โปรไฟล์แบบ JSON สำหรับ join (คืน NULL เมื่อไม่มีแถว) */
export function profileJson(alias: string) {
  const pairs = [
    ...BASE_COLUMNS.map((column) => `'${column}', ${alias}.${column}`),
    ...OPTIONAL_COLUMNS.map((column) => `'${column}', to_jsonb(${alias})->'${column}'`),
  ];
  return `CASE WHEN ${alias}.id IS NULL THEN NULL ELSE jsonb_build_object(${pairs.join(", ")}) END`;
}

/** รายการคอลัมน์สำหรับ SELECT / RETURNING ตรงจากตาราง profiles */
export function profileColumns(alias: string, extra: string[] = []) {
  return [
    ...[...BASE_COLUMNS, ...extra].map((column) => `${alias}.${column}`),
    `to_jsonb(${alias})->>'account_type' AS account_type`,
    `to_jsonb(${alias})->>'bot_description' AS bot_description`,
    `to_jsonb(${alias})->'custom_tags' AS custom_tags`,
  ].join(", ");
}

/** ข้อมูลลูกค้าที่แนบไปกับรายการอื่น — ไม่มีรหัสพอร์ทัล */
export function clientJson(alias: string) {
  return `CASE WHEN ${alias}.id IS NULL THEN NULL ELSE to_jsonb(${alias}) - 'portal_token' END`;
}

/** รหัสพอร์ทัลเห็นเฉพาะคนที่จัดการโปรเจกต์ได้ */
export function hidePortalToken<T extends Record<string, unknown>>(row: T, role: TeamRole): T {
  if (hasPermission(role, "manage_clients") || !("portal_token" in row)) return row;
  const safe = { ...row };
  delete (safe as Record<string, unknown>).portal_token;
  return safe;
}
