/** รับเฉพาะลิงก์ภายในเว็บนี้ (ขึ้นต้นด้วย / ตัวเดียว) อย่างอื่นคืน null */
export function internalLink(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const link = value.trim();
  if (!link || link.length > 2_000 || !/^\/(?![/\\])/.test(link) || /[\u0000-\u001f\\]/.test(link)) return null;
  return link;
}
