import type { Channel, Profile } from "./types";

export const CHAT_UNREAD_EVENT = "lcs-chat-unread";

export function notifyChatUnreadChanged() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(CHAT_UNREAD_EVENT));
}

export function isDmChannel(channel: Pick<Channel, "kind" | "name">) {
  return channel.kind === "dm" || channel.name.startsWith("dm:");
}

export function otherDmUserId(channel: Pick<Channel, "dm_key" | "name">, currentUserId: string) {
  const key = channel.dm_key || (channel.name.startsWith("dm:") ? channel.name.slice(3) : "");
  const parts = key.split(":").filter(Boolean);
  return parts.length === 2 ? parts.find((id) => id !== currentUserId) ?? null : null;
}

export function channelTitle(channel: Channel, profiles: Profile[], currentUserId: string | undefined) {
  if (!isDmChannel(channel) || !currentUserId) return channel.name.startsWith("#") ? channel.name.slice(1) : channel.name;
  const other = profiles.find((p) => p.id === otherDmUserId(channel, currentUserId));
  return other?.display_name ?? "ข้อความส่วนตัว";
}
