export class ChatInputError extends Error {}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const MAX_MESSAGE = 10_000;

export function uuid(value: unknown): string | null {
  return typeof value === "string" && UUID_RE.test(value) ? value : null;
}

function optionalId(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  const id = uuid(value);
  if (!id) throw new ChatInputError("ข้อความอ้างอิงไม่ถูกต้อง");
  return id;
}

export function messageText(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new ChatInputError("ข้อความไม่ถูกต้อง");
  if (value.length > MAX_MESSAGE) throw new ChatInputError("ข้อความยาวเกิน 10,000 ตัวอักษร แบ่งส่งเป็นหลายข้อความ");
  return value.trim() || null;
}

/** ลิงก์ไฟล์กลายเป็นปุ่มบนจอทุกคน จึงรับเฉพาะ http(s) */
function fileLink(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  try {
    if (typeof value === "string" && value.length <= 2_000 && /^https?:$/.test(new URL(value).protocol)) return value;
  } catch { /* แจ้งด้านล่าง */ }
  throw new ChatInputError("ลิงก์ไฟล์แนบไม่ถูกต้อง");
}

const short = (value: unknown, max: number) => (typeof value === "string" ? value.slice(0, max) || null : null);

export function parseMessage(data: Record<string, unknown>) {
  const channel_id = uuid(data.channel_id);
  if (!channel_id) throw new ChatInputError("รหัสห้องไม่ถูกต้อง");
  const content = messageText(data.content);
  const file_url = fileLink(data.file_url);
  if (!content && !file_url) throw new ChatInputError("พิมพ์ข้อความหรือแนบไฟล์ก่อนส่ง");
  return {
    /** รหัสจากเครื่องผู้ส่ง ส่งซ้ำด้วยรหัสเดิมจะไม่ได้ข้อความซ้ำ */
    id: optionalId(data.id),
    channel_id,
    content,
    file_url,
    file_name: file_url ? short(data.file_name, 255) : null,
    file_type: file_url ? short(data.file_type, 255) : null,
    mentioned_ids: Array.isArray(data.mentioned_ids) ? [...new Set(data.mentioned_ids.filter((id) => uuid(id)))].slice(0, 100) : [],
    reply_to_id: optionalId(data.reply_to_id),
    thread_id: optionalId(data.thread_id),
    linked_task_id: optionalId(data.linked_task_id),
  };
}
