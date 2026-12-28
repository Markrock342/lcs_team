import { useState } from "react";

const kept = new Map<string, string>();

/** ข้อความที่พิมพ์ค้างในแผง ปิดหรือย่อจอแล้วกลับมายังอยู่ จนกว่าจะส่งหรือโหลดหน้าใหม่ */
export function useKeptText(key: string) {
  const [text, setText] = useState(() => kept.get(key) ?? "");
  return [text, (next: string) => {
    if (next) kept.set(key, next); else kept.delete(key);
    setText(next);
  }] as const;
}
