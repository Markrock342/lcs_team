import type {
  ClientStatus,
  InteractionOutcome,
  InteractionType,
  ProjectType,
  ProspectStatus,
  SalesStage,
  TaskPriority,
  TaskStatus,
  TeamRole,
} from "./types";

export const TEAM = {
  name: "Limit Code Studio",
  shortName: "LCS",
  tagline: "Freelance Software House",
  members: [
    { username: "mark", displayName: "Mark", role: "pm" as TeamRole, title: "Project Manager" },
    { username: "knott", displayName: "Knott", role: "backend" as TeamRole, title: "Backend Developer" },
    { username: "bank", displayName: "Bank", role: "design" as TeamRole, title: "UX/UI & Frontend" },
    { username: "sale", displayName: "Sale", role: "sale" as TeamRole, title: "Sales" },
  ],
};

export const PROJECT_TYPE_LABELS: Record<ProjectType, string> = {
  mobile_app: "📱 แอพมือถือ",
  web_app: "🌐 Web Application",
  website: "🏠 เว็บไซต์",
  system: "⚙️ ระบบภายใน",
  design: "🎨 UI/UX Design",
  maintenance: "🔧 ดูแล/บำรุงรักษา",
  consulting: "💡 ที่ปรึกษา/วางระบบ",
  other: "📋 อื่นๆ",
};

export const CLIENT_STATUS_LABELS: Record<ClientStatus, string> = {
  lead: "ลูกค้าใหม่",
  active: "กำลังทำ",
  completed: "เสร็จแล้ว",
  paused: "พักงาน",
};

export const CLIENT_STATUS_COLORS: Record<ClientStatus, string> = {
  lead: "status-blue",
  active: "status-amber",
  completed: "status-green",
  paused: "status-slate",
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  pending: "ต้องทำ",
  waiting: "ต้องทำ",
  in_progress: "กำลังทำ",
  review: "รอตรวจ",
  done: "เสร็จแล้ว",
};

export const TASK_STATUS_COLORS: Record<TaskStatus, string> = {
  pending: "status-slate",
  waiting: "status-slate",
  in_progress: "status-blue",
  review: "status-violet",
  done: "status-green",
};

/** ขั้นของงานที่ทีมเห็น 4 ช่อง — pending กับ waiting ในฐานข้อมูลรวมเป็น "ต้องทำ" */
export const TASK_COLUMNS: { key: "todo" | "in_progress" | "review" | "done"; statuses: TaskStatus[]; to: TaskStatus; label: string }[] = [
  { key: "todo", statuses: ["pending", "waiting"], to: "pending", label: TASK_STATUS_LABELS.pending },
  { key: "in_progress", statuses: ["in_progress"], to: "in_progress", label: TASK_STATUS_LABELS.in_progress },
  { key: "review", statuses: ["review"], to: "review", label: TASK_STATUS_LABELS.review },
  { key: "done", statuses: ["done"], to: "done", label: TASK_STATUS_LABELS.done },
];

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  low: "ต่ำ",
  medium: "ปานกลาง",
  high: "สูง",
  urgent: "ด่วน",
};

export const TASK_PRIORITY_COLORS: Record<TaskPriority, string> = {
  low: "status-slate",
  medium: "status-blue",
  high: "status-amber",
  urgent: "status-red",
};

export const ROLE_LABELS: Record<TeamRole, string> = {
  admin: "Admin",
  pm: "PM",
  accounting: "บัญชี",
  backend: "BE",
  frontend: "FN",
  design: "UI",
  sale: "Sale",
  guest: "Guest",
};

export const ROLE_ASSIGN_LABELS: Record<TeamRole, string> = {
  admin: "Admin",
  pm: "PM",
  accounting: "บัญชี",
  backend: "Backend (BE)",
  frontend: "Front End (FN)",
  design: "Design (UI)",
  sale: "Sale",
  guest: "Guest",
};

export const ROLE_COLORS: Record<TeamRole, string> = {
  admin: "bg-(--status-red-bg) text-(--status-red-fg)",
  pm: "bg-(--status-amber-bg) text-(--status-amber-fg)",
  accounting: "bg-(--status-green-bg) text-(--status-green-fg)",
  backend: "bg-(--status-blue-bg) text-(--status-blue-fg)",
  frontend: "bg-(--status-violet-bg) text-(--status-violet-fg)",
  design: "bg-(--timeline-pink-bg) text-(--timeline-pink-fg)",
  sale: "bg-(--timeline-green-bg) text-(--timeline-green-fg)",
  guest: "bg-(--status-slate-bg) text-(--status-slate-fg)",
};

export const SALES_STAGE_LABELS: Record<SalesStage, string> = {
  lead: "ลีดใหม่",
  talking: "กำลังคุย",
  quoted: "เสนอราคา",
  won: "ปิดได้",
  lost: "หลุด",
};

export const SALES_STAGE_COLORS: Record<SalesStage, string> = {
  lead: "status-blue",
  talking: "status-amber",
  quoted: "status-violet",
  won: "status-green",
  lost: "status-red",
};

export const SALES_STAGES: SalesStage[] = [
  "lead",
  "talking",
  "quoted",
  "won",
  "lost",
];

export const PROSPECT_STATUS_LABELS: Record<ProspectStatus, string> = {
  new: "ยังไม่คัด",
  assigned: "มอบหมายแล้ว",
  contacted: "ติดต่อแล้ว",
  interested: "สนใจ",
  not_interested: "ไม่สนใจ",
  converted: "เป็นดีลแล้ว",
};

export const PROSPECT_STATUS_COLORS: Record<ProspectStatus, string> = {
  new: "status-slate",
  assigned: "status-blue",
  contacted: "status-amber",
  interested: "status-violet",
  not_interested: "status-red",
  converted: "status-green",
};

export const PROSPECT_STATUSES: ProspectStatus[] = [
  "new",
  "assigned",
  "contacted",
  "interested",
  "not_interested",
  "converted",
];

export const INTERACTION_TYPE_LABELS: Record<InteractionType, string> = {
  call: "โทร",
  email_draft: "ร่างอีเมล",
  note: "บันทึก",
  follow_up: "นัดติดตาม",
};

export const INTERACTION_OUTCOME_LABELS: Record<InteractionOutcome, string> = {
  reached: "คุยได้",
  no_answer: "ไม่รับสาย",
  voicemail: "ฝากข้อความ",
  emailed: "ส่งเมลแล้ว",
  interested: "สนใจ",
  not_interested: "ไม่สนใจ",
  callback: "นัดโทรกลับ",
};

export const CLIENT_LINK_FIELDS = [
  { key: "repo_url", label: "Git Repo", placeholder: "https://github.com/..." },
  { key: "supabase_url", label: "Supabase", placeholder: "https://xxx.supabase.co" },
  { key: "figma_url", label: "Figma", placeholder: "https://figma.com/..." },
  { key: "staging_url", label: "Staging", placeholder: "https://staging.example.com" },
  { key: "production_url", label: "Production", placeholder: "https://example.com" },
  { key: "docs_url", label: "Docs / Notion", placeholder: "https://notion.so/..." },
  { key: "drive_url", label: "Google Drive", placeholder: "https://drive.google.com/..." },
] as const;

export const TASK_BAR_COLORS = [
  { bg: "bg-[var(--timeline-blue-bg)]", text: "text-[var(--timeline-blue-fg)]", border: "border-[var(--timeline-blue-border)]" },
  { bg: "bg-[var(--timeline-green-bg)]", text: "text-[var(--timeline-green-fg)]", border: "border-[var(--timeline-green-border)]" },
  { bg: "bg-[var(--timeline-violet-bg)]", text: "text-[var(--timeline-violet-fg)]", border: "border-[var(--timeline-violet-border)]" },
  { bg: "bg-[var(--timeline-orange-bg)]", text: "text-[var(--timeline-orange-fg)]", border: "border-[var(--timeline-orange-border)]" },
  { bg: "bg-[var(--timeline-pink-bg)]", text: "text-[var(--timeline-pink-fg)]", border: "border-[var(--timeline-pink-border)]" },
  { bg: "bg-[var(--timeline-amber-bg)]", text: "text-[var(--timeline-amber-fg)]", border: "border-[var(--timeline-amber-border)]" },
  { bg: "bg-[var(--timeline-blue-bg)]", text: "text-[var(--timeline-blue-fg)]", border: "border-[var(--timeline-blue-border)]" },
  { bg: "bg-[var(--timeline-pink-bg)]", text: "text-[var(--timeline-pink-fg)]", border: "border-[var(--timeline-pink-border)]" },
];
