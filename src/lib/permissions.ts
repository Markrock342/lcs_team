import type { Profile, TeamRole } from "./types";

export type Permission =
  | "manage_team"
  | "manage_clients"
  | "manage_tasks"
  | "manage_invoices"
  | "manage_templates"
  | "export_data"
  | "view_finance";

export const ROLE_PERMISSIONS: Record<TeamRole, Permission[]> = {
  admin: [
    "manage_team",
    "manage_clients",
    "manage_tasks",
    "manage_invoices",
    "manage_templates",
    "export_data",
    "view_finance",
  ],
  pm: [
    "manage_clients",
    "manage_tasks",
    "manage_invoices",
    "manage_templates",
    "export_data",
  ],
  accounting: ["manage_tasks", "manage_invoices", "export_data", "view_finance"],
  backend: ["manage_tasks"],
  frontend: ["manage_tasks"],
  design: ["manage_tasks"],
  sale: [
    "manage_clients",
    "manage_invoices",
    "export_data",
  ],
  guest: [],
};

export const ROLE_DESCRIPTIONS: Record<TeamRole, string> = {
  admin: "Admin — สิทธิ์ครบ รวมหน้าการเงินและจัดการทีม",
  pm: "PM — ลูกค้า งาน ใบแจ้งหนี้ เทมเพลต ไม่เห็นสลิปและยอดกองกลาง",
  accounting: "บัญชี — จัดการหน้าการเงิน ใบแจ้งหนี้ สลิป และยอดเงิน",
  backend: "BE — รับงาน dev/API ที่มอบหมาย",
  frontend: "FN — รับงาน frontend ที่มอบหมาย",
  design: "UI — รับงานออกแบบที่มอบหมาย",
  sale: "Sale — ลีด ดีล ใบเสนอราคา และลูกค้า",
  guest: "Guest — ยังไม่ได้รับสิทธิ์ เห็นเฉพาะหน้ารอผู้ดูแลอนุมัติ",
};

/** Role ที่ admin กำหนดให้สมาชิกได้ */
export const ASSIGNABLE_ROLES: TeamRole[] = [
  "admin",
  "pm",
  "accounting",
  "backend",
  "frontend",
  "design",
  "sale",
  "guest",
];

export function hasPermission(role: TeamRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function isAdmin(role: TeamRole): boolean {
  return role === "admin";
}

export function isGuest(role: TeamRole | null | undefined): boolean {
  return role === "guest";
}

/** สมาชิกทีม (ไม่ใช่ guest) — สร้าง/แก้ไข/ลบเนื้อหางานได้ */
export function canEdit(role: TeamRole | null | undefined): boolean {
  return !!role && role !== "guest";
}

type FinanceActor =
  | TeamRole
  | Pick<Profile, "role">
  | null
  | undefined;

/** หน้าการเงิน / สลิป / ยอดเงิน — ใช้บทบาทจริงเหมือนฝั่ง server ป้ายหน้าที่ไม่ให้สิทธิ์ */
export function canViewFinance(actor: FinanceActor): boolean {
  if (!actor) return false;
  return hasPermission(typeof actor === "string" ? actor : actor.role, "view_finance");
}
