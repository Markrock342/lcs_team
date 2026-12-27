import type { ChatGif } from "@/lib/chat-gif";

export type Draft = { text: string; file: File | null; gif: ChatGif | null; task: { id: string; title: string } | null };

/** ร่างแยกตามคน ห้อง และเธรด ไฟล์แนบจึงไม่ตามไปห้องอื่น */
const drafts = new Map<string, Draft>();
const storageKey = (key: string) => `lcs-chat-draft:${key}`;
export const draftKey = (userId: string, roomId: string, threadId?: string | null) => [userId, roomId, threadId].filter(Boolean).join(":");

export function readDraft(key: string): Draft {
  const kept = drafts.get(key);
  if (kept) return kept;
  let text = "";
  try { text = sessionStorage.getItem(storageKey(key)) ?? ""; } catch { /* เก็บไม่ได้ก็เริ่มจากว่าง */ }
  return { text, file: null, gif: null, task: null };
}

export function keepDraft(key: string, draft: Draft) {
  const empty = !draft.text.trim() && !draft.file && !draft.gif && !draft.task;
  if (empty) drafts.delete(key);
  else drafts.set(key, draft);
  try {
    if (draft.text.trim()) sessionStorage.setItem(storageKey(key), draft.text);
    else sessionStorage.removeItem(storageKey(key));
  } catch { /* ร่างยังอยู่ในหน่วยความจำ */ }
}
