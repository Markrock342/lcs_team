import { daysBetweenInclusive } from "@/lib/task-schedule";

/** ข้อมูลที่ผู้ใช้ส่งมาผิดเงื่อนไข ข้อความนี้แสดงให้ผู้ใช้เห็นได้ */
export class TaskInputError extends Error {
  readonly status: 400 | 404 | 409;
  constructor(message: string, status: 400 | 404 | 409 = 400) {
    super(message);
    this.name = "TaskInputError";
    this.status = status;
  }
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const STATUSES = ["pending", "waiting", "in_progress", "review", "done"];
const PRIORITIES = ["low", "medium", "high", "urgent"];
const MAX_ASSIGNEES = 20;

const empty = (value: unknown) => value === undefined || value === null || value === "";

function text(label: string, max: number) {
  return (value: unknown) => {
    if (empty(value)) return null;
    if (typeof value !== "string" || value.length > max) throw new TaskInputError(`${label}ไม่ถูกต้องหรือยาวเกินไป`);
    return value.trim() || null;
  };
}

function uuid(label: string) {
  return (value: unknown) => {
    if (empty(value)) return null;
    if (typeof value !== "string" || !UUID_RE.test(value)) throw new TaskInputError(`${label}ไม่ถูกต้อง`);
    return value;
  };
}

function date(label: string) {
  return (value: unknown) => {
    if (empty(value)) return null;
    const time = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00Z`) : NaN;
    // วันที่ไม่มีจริง เช่น 31 ก.พ. ต้องไม่ผ่าน
    if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== value) throw new TaskInputError(`${label}ไม่ถูกต้อง`);
    return value as string;
  };
}

function oneOf(label: string, allowed: string[], fallback: string) {
  return (value: unknown) => {
    if (empty(value)) return fallback;
    if (typeof value !== "string" || !allowed.includes(value)) throw new TaskInputError(`${label}ไม่ถูกต้อง`);
    return value;
  };
}

function integer(label: string, min: number, max: number, fallback: number) {
  return (value: unknown) => {
    if (empty(value)) return fallback;
    const number = Number(value);
    if (!Number.isInteger(number) || number < min || number > max) throw new TaskInputError(`${label}ไม่ถูกต้อง`);
    return number;
  };
}

/** ช่องที่แก้ได้ทั้งหมด ช่องนอกรายการนี้ถูกมองข้าม */
const FIELDS = {
  title: (value: unknown) => {
    const title = typeof value === "string" ? value.trim() : "";
    if (!title || title.length > 500) throw new TaskInputError("กรอกชื่องาน (ไม่เกิน 500 ตัวอักษร)");
    return title;
  },
  description: text("รายละเอียด", 20_000),
  client_id: uuid("โปรเจกต์"),
  parent_id: uuid("งานหลัก"),
  status: oneOf("สถานะงาน", STATUSES, "pending"),
  priority: oneOf("ความสำคัญ", PRIORITIES, "medium"),
  assigned_to: uuid("ผู้รับผิดชอบ"),
  start_date: date("วันเริ่ม"),
  due_date: date("กำหนดส่ง"),
  duration_days: integer("จำนวนวัน", 1, 3650, 1),
  progress: integer("ความคืบหน้า", 0, 100, 0),
  image_url: text("ภาพงาน", 2_000),
};

export type TaskField = keyof typeof FIELDS;
export type TaskValues = Record<TaskField, string | number | null>;
export const TASK_FIELDS = Object.keys(FIELDS) as TaskField[];

/** ตรวจลำดับวันและคิดจำนวนวันจากวันจริงเมื่อมีครบทั้งสองช่อง */
export function withDuration<T extends { start_date?: unknown; due_date?: unknown }>(values: T) {
  const { start_date: start, due_date: due } = values;
  if (typeof start !== "string" || typeof due !== "string") return values;
  if (due < start) throw new TaskInputError("กำหนดส่งต้องไม่อยู่ก่อนวันเริ่ม");
  return { ...values, duration_days: daysBetweenInclusive(start, due) };
}

/** งานใหม่: ช่องที่ไม่ส่งมาใช้ค่าเริ่มต้น */
export function parseNewTask(body: Record<string, unknown>): TaskValues {
  const values = Object.fromEntries(TASK_FIELDS.map((field) => [field, FIELDS[field](body[field])])) as TaskValues;
  return withDuration(values) as TaskValues;
}

/** แก้งาน: คืนเฉพาะช่องที่ส่งมา ช่องอื่นต้องไม่เปลี่ยน */
export function parseTaskChanges(body: Record<string, unknown>): Partial<TaskValues> {
  const changes = Object.fromEntries(
    TASK_FIELDS.filter((field) => body[field] !== undefined).map((field) => [field, FIELDS[field](body[field])]),
  ) as Partial<TaskValues>;
  if (!Object.keys(changes).length) throw new TaskInputError("ไม่มีข้อมูลที่ต้องแก้ไข");
  if (changes.parent_id && changes.parent_id === body.id) throw new TaskInputError("เลือกงานตัวเองเป็นงานหลักไม่ได้");
  return changes;
}

/** ค่าที่ผู้ใช้เห็นก่อนแก้ ถ้าไม่ตรงกับของจริงแปลว่ามีคนแก้ช่องเดียวกันไปก่อน */
export function changedByOther(current: Record<string, unknown>, changes: Partial<TaskValues>, expected: unknown): boolean {
  if (!expected || typeof expected !== "object" || Array.isArray(expected)) return false;
  const seen = expected as Record<string, unknown>;
  return (Object.keys(changes) as TaskField[]).some(
    (field) => field in seen && (seen[field] ?? null) !== (current[field] ?? null) && (current[field] ?? null) !== changes[field],
  );
}

/** คนที่แบ่งงานให้ ตัดคนซ้ำ */
export function parseAssignees(value: unknown): string[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_ASSIGNEES || !value.every((id) => typeof id === "string" && UUID_RE.test(id))) {
    throw new TaskInputError("รายชื่อผู้รับผิดชอบไม่ถูกต้อง");
  }
  return [...new Set(value as string[])];
}
