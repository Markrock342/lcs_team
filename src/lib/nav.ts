import type { LucideIcon } from "lucide-react";
import {
  Bell,
  Bot,
  Calendar,
  CheckSquare,
  CircleDollarSign,
  Clock,
  Code2,
  FolderKanban,
  Handshake,
  History,
  LayoutDashboard,
  LayoutTemplate,
  MessageCircle,
  MoreHorizontal,
  Newspaper,
  Receipt,
  Search,
  Settings,
  Sun,
  UserRound,
  Wallet,
} from "lucide-react";
import type { Permission } from "@/lib/permissions";

/** สีประจำเมนู — ค่าจริงอยู่ที่ --menu-* ใน globals.css */
export type MenuTone = "today" | "tasks" | "projects" | "code" | "chat" | "assistant" | "finance" | "schedule";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  tone?: MenuTone;
  /** คำอธิบายสั้นๆ ในหน้าเพิ่มเติม */
  desc?: string;
  /** เห็นเมนูเมื่อมีสิทธิ์อย่างน้อยหนึ่งข้อ · ไม่ระบุ = ทุกคนในทีม */
  anyOf?: Permission[];
};

/** เมนูหลัก */
export const MAIN_NAV: NavItem[] = [
  { href: "/today", label: "วันนี้", icon: Sun, tone: "today" },
  { href: "/tasks", label: "งาน", icon: CheckSquare, tone: "tasks" },
  { href: "/clients", label: "โปรเจกต์", icon: FolderKanban, tone: "projects" },
  { href: "/code", label: "โค้ด", icon: Code2, tone: "code", desc: "ความเคลื่อนไหวและไฟล์ของแต่ละโปรเจกต์" },
  { href: "/chat", label: "แชททีม", icon: MessageCircle, tone: "chat" },
  { href: "/assistant", label: "LCS Assistant", icon: Bot, tone: "assistant", desc: "ถามเรื่องงานและโค้ด" },
];

/** เมนูเพิ่มเติม */
export const EXTRA_NAV: NavItem[] = [
  { href: "/finance", label: "การเงิน", icon: CircleDollarSign, tone: "finance", desc: "ใครค้างจ่าย รับเงิน และจ่ายเงิน", anyOf: ["view_finance", "manage_invoices"] },
  { href: "/schedule", label: "ตารางงาน", icon: Calendar, tone: "schedule", desc: "ปฏิทินงานของทีม" },
];

/** หน้าที่ซ่อนจากเมนู ยังเปิดด้วยลิงก์เดิมได้ และต้องมีชื่อให้หัวหน้าเพจ */
export const HIDDEN_NAV: NavItem[] = [
  { href: "/settings", label: "ตั้งค่า", icon: Settings },
  { href: "/team", label: "สมาชิกทีม", icon: UserRound },
  { href: "/notifications", label: "การแจ้งเตือน", icon: Bell },
  { href: "/invoices", label: "เอกสารการเงิน", icon: Receipt, tone: "finance" },
  { href: "/payouts", label: "บัญชีรับโอน", icon: Wallet, tone: "finance" },
  { href: "/dashboard", label: "ภาพรวมธุรกิจ", icon: LayoutDashboard },
  { href: "/sales", label: "แผนกขาย", icon: Handshake },
  { href: "/time-reports", label: "รายงานเวลา", icon: Clock },
  { href: "/search", label: "ค้นหา", icon: Search },
  { href: "/templates", label: "เทมเพลต", icon: LayoutTemplate },
  { href: "/activity", label: "ประวัติกิจกรรม", icon: History },
  { href: "/press", label: "ข่าวและสื่อ", icon: Newspaper },
];

const MORE_ITEM: NavItem = { href: "/more", label: "เพิ่มเติม", icon: MoreHorizontal };
const MOBILE_HREFS = ["/today", "/tasks", "/clients", "/chat"];

/** แถบล่างมือถือ 5 ช่อง */
export const MOBILE_NAV: NavItem[] = [
  ...MAIN_NAV.filter((item) => MOBILE_HREFS.includes(item.href)),
  MORE_ITEM,
];

/** เมนูที่ไม่อยู่ในแถบล่างมือถือ — แสดงในหน้าเพิ่มเติม */
export const MORE_NAV: NavItem[] = [
  ...MAIN_NAV.filter((item) => !MOBILE_HREFS.includes(item.href)),
  ...EXTRA_NAV,
];

export const ALL_APP_PATHS: NavItem[] = [...MAIN_NAV, ...EXTRA_NAV, ...HIDDEN_NAV, MORE_ITEM];

export function filterNavByAccess(items: NavItem[], can: (permission: Permission) => boolean): NavItem[] {
  return items.filter((item) => !item.anyOf || item.anyOf.some(can));
}

function isUnder(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** หน้าปัจจุบันเป็นของเมนูไหน — ใช้หาชื่อ ไอคอน และสี */
export function navItemFor(pathname: string): NavItem | undefined {
  return ALL_APP_PATHS.find((item) => isUnder(pathname, item.href));
}

/** เมนูที่ต้องสว่างในชุดเดียวกันมีได้อันเดียว · "เพิ่มเติม" สว่างเมื่อหน้านั้นไม่มีช่องของตัวเอง */
export function activeHref(pathname: string, items: NavItem[]): string | undefined {
  return items.find((item) => item.href !== "/more" && isUnder(pathname, item.href))?.href
    ?? items.find((item) => item.href === "/more")?.href;
}
