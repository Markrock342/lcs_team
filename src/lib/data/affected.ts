/** แก้ข้อมูลที่ API ใด แล้วหน้าจอที่ใช้ API ใดต้องโหลดใหม่บ้าง — แก้จุดเดียวที่นี่ */
const AFFECTED: Record<string, string[]> = {
  "/api/neon/tasks": ["/api/neon/tasks", "/api/neon/today", "/api/neon/clients", "/api/neon/projects", "/api/neon/activity"],
  "/api/neon/checklist": ["/api/neon/checklist", "/api/neon/tasks"],
  "/api/neon/task-attachments": ["/api/neon/task-attachments", "/api/neon/tasks"],
  "/api/neon/time-entries": ["/api/neon/time-entries"],
  "/api/neon/clients": ["/api/neon/clients", "/api/neon/tasks", "/api/neon/today", "/api/neon/invoices", "/api/github"],
  "/api/neon/client-files": ["/api/neon/clients", "/api/neon/client-files"],
  "/api/neon/invoices": ["/api/neon/invoices", "/api/neon/accounting", "/api/neon/clients", "/api/neon/today"],
  "/api/neon/accounting": ["/api/neon/accounting", "/api/neon/invoices"],
  "/api/neon/sales": ["/api/neon/sales", "/api/neon/today"],
  "/api/neon/profiles": ["/api/neon/profiles", "/api/neon/tasks", "/api/neon/accounting"],
  "/api/neon/notifications": ["/api/neon/today"],
  "/api/assistant": ["/api/assistant"],
};

/** งานเบื้องหลังที่ยิงถี่และไม่เปลี่ยนสิ่งที่หน้าจอแสดง */
function isBackgroundWrite(path: string, body: unknown) {
  return path === "/api/neon/profiles" && typeof body === "string" && /last_seen_at|"theme"/.test(body);
}

export function affectedPrefixes(input: string, body?: unknown): string[] {
  const path = input.split("?")[0];
  if (isBackgroundWrite(path, body)) return [];
  const match = Object.keys(AFFECTED)
    .filter((prefix) => path === prefix || path.startsWith(`${prefix}/`))
    .sort((a, b) => b.length - a.length)[0];
  return match ? AFFECTED[match] : [];
}

export function isAffected(key: unknown, prefixes: string[]) {
  if (typeof key !== "string") return false;
  const path = key.split("?")[0];
  return prefixes.some((prefix) => path === prefix || path.startsWith(`${prefix}/`));
}
