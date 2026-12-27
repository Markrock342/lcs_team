import { isDmChannel as isPrivate, otherDmUserId } from "@/lib/chat-workspace";
import type { Channel, Profile } from "@/lib/types";

export type LastMessage = { created_at: string; content: string | null; file_name: string | null; sender_id: string; sender_name: string | null };
export type Room = Channel & { last_message?: LastMessage | null };
export type Sidebar = { channels: Room[]; counts: Record<string, number>; online: string[] };
export type Person = { profile: Profile; room: Room | null; unread: number };

export { isPrivate };

/** ห้องที่มีข้อความใหม่อยู่บน แล้วตามด้วยห้องที่คุยล่าสุด */
export function sortRooms(rooms: Room[], counts: Record<string, number>): Room[] {
  const at = (room: Room) => room.last_message?.created_at ?? room.created_at;
  return rooms.filter((room) => !isPrivate(room)).sort((a, b) =>
    Number(Boolean(counts[b.id])) - Number(Boolean(counts[a.id])) || at(b).localeCompare(at(a)) || a.name.localeCompare(b.name, "th"));
}

/** ทุกคนที่คุยด้วยได้ คนที่มีข้อความใหม่หรือเพิ่งคุยอยู่บน */
export function listPeople(profiles: Profile[], rooms: Room[], counts: Record<string, number>, me: string): Person[] {
  const byPerson = new Map(rooms.filter(isPrivate).map((room) => [otherDmUserId(room, me) ?? "", room]));
  return profiles
    .filter((profile) => profile.id !== me && (profile.role !== "guest" || byPerson.has(profile.id)))
    .map((profile) => {
      const room = byPerson.get(profile.id) ?? null;
      return { profile, room, unread: room ? counts[room.id] ?? 0 : 0 };
    })
    .sort((a, b) => Number(b.unread > 0) - Number(a.unread > 0)
      || (b.room?.last_message?.created_at ?? "").localeCompare(a.room?.last_message?.created_at ?? "")
      || a.profile.display_name.localeCompare(b.profile.display_name, "th"));
}

export function lastLine(last: LastMessage | null | undefined, me: string, withName = true): string {
  if (!last) return "";
  const text = last.content?.replace(/\s+/g, " ") || last.file_name || "ไฟล์แนบ";
  if (last.sender_id === me) return `คุณ: ${text}`;
  return withName && last.sender_name ? `${last.sender_name}: ${text}` : text;
}

/** ห้องจากลิงก์ รับทั้งรหัสและชื่อห้อง */
export function findRoom(param: string | null, rooms: Room[]): Room | null {
  if (!param) return null;
  return rooms.find((room) => room.id === param) ?? rooms.find((room) => room.name === param) ?? null;
}

/** ห้องที่เปิดเองบนจอใหญ่: ห้องที่คุยค้างไว้ แล้วห้องกลาง */
export function defaultRoom(rooms: Room[], remembered: string | null): Room | null {
  return findRoom(remembered, rooms) ?? rooms.find((room) => room.name === "general") ?? rooms[0] ?? null;
}
