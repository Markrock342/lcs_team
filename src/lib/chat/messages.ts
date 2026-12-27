import { format, isToday, isYesterday } from "date-fns";
import { th } from "date-fns/locale";
import type { Message } from "@/lib/types";

const GROUP_MS = 5 * 60_000;

export type OlderPages = { items: Message[]; hasMore: boolean };

/** ต่อข้อความเก่าที่กดโหลดเพิ่มเข้ากับชุดล่าสุด ถ้าสองชุดไม่ต่อกันแล้วให้ทิ้งชุดเก่า ไม่ให้มีช่องหายโดยไม่รู้ตัว */
export function joinPages(older: OlderPages | undefined, latest: Message[], latestHasMore: boolean): OlderPages {
  if (!older) return { items: latest, hasMore: latestHasMore };
  const newest = new Set(latest.map((message) => message.id));
  if (latestHasMore && !older.items.some((message) => newest.has(message.id))) return { items: latest, hasMore: true };
  return { items: [...older.items.filter((message) => !newest.has(message.id)), ...latest], hasMore: older.hasMore };
}

/** ข้อความติดกันของคนเดิม ไม่ต้องขึ้นชื่อและรูปซ้ำ */
export function isFollowUp(previous: Message | undefined, message: Message): boolean {
  return Boolean(previous) && previous!.sender_id === message.sender_id && !message.reply_to_id
    && new Date(message.created_at).getTime() - new Date(previous!.created_at).getTime() < GROUP_MS
    && dayLabel(previous!.created_at) === dayLabel(message.created_at);
}

export const clock = (date: string) => format(new Date(date), "HH:mm", { locale: th });

export function dayLabel(date: string): string {
  const day = new Date(date);
  if (isToday(day)) return "วันนี้";
  if (isYesterday(day)) return "เมื่อวาน";
  return format(day, "d MMMM yyyy", { locale: th });
}

/** เวลาสั้นในรายชื่อห้อง */
export function shortTime(date: string): string {
  const day = new Date(date);
  if (isToday(day)) return clock(date);
  return isYesterday(day) ? "เมื่อวาน" : format(day, "d MMM", { locale: th });
}

export type TextPart = { text: string; kind: "text" | "mention" | "link" | "page" };

/** แยกชื่อคน ลิงก์เว็บ และลิงก์หน้าในระบบ ออกจากข้อความ */
export function splitText(content: string): TextPart[] {
  const parts: TextPart[] = [];
  const add = (text: string, kind: TextPart["kind"]) => {
    const last = parts.at(-1);
    if (kind === "text" && last?.kind === "text") last.text += text;
    else if (text) parts.push({ text, kind });
  };
  for (const piece of content.split(/(https?:\/\/[^\s<>"]+)/)) {
    if (/^https?:\/\//.test(piece)) { add(piece, "link"); continue; }
    for (const word of piece.split(/(\s+)/)) {
      const mention = word.match(/^(@\w+)(.*)$/);
      if (mention) { add(mention[1], "mention"); add(mention[2], "text"); }
      else add(word, /^\/(tasks|clients|sales|code)([/?]\S*)?$/.test(word) ? "page" : "text");
    }
  }
  return parts;
}

/** ข้อความที่คนอื่นส่งและเรายังไม่ได้อ่าน */
export function unreadIds(messages: Message[], me: string): string[] {
  return messages
    .filter((message) => message.sender_id !== me && !message.deleted_at && !(message.reads ?? []).some((read) => read.user_id === me))
    .map((message) => message.id);
}

/** เปลี่ยนข้อความเป็นงาน: บรรทัดแรกเป็นชื่อ ทั้งข้อความกับลิงก์กลับเป็นรายละเอียด */
export function taskFromMessage(message: Message, place: string, link: string): { title: string; description: string } {
  const content = message.content?.trim() ?? "";
  const first = content.split("\n")[0].trim() || message.file_name || "งานจากแชท";
  const title = first.length > 120 ? `${first.slice(0, 117)}...` : first;
  const lines = [content !== title ? content : "", message.file_url ? `ไฟล์แนบ: ${message.file_url}` : "", `จากแชท ${place} โดย ${message.sender?.display_name ?? "ไม่มีชื่อ"}: ${link}`];
  return { title, description: lines.filter(Boolean).join("\n\n") };
}

export function toggleReaction(message: Message, emoji: string, user: { id: string; display_name: string }): Message {
  const reactions = message.reactions ?? [];
  const mine = reactions.find((reaction) => reaction.user_id === user.id && reaction.emoji === emoji);
  return {
    ...message,
    reactions: mine
      ? reactions.filter((reaction) => reaction !== mine)
      : [...reactions, { id: `temp-${message.id}-${emoji}`, message_id: message.id, user_id: user.id, emoji, created_at: new Date().toISOString(), user }],
  };
}
