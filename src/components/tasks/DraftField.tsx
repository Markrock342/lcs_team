"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Input, Textarea } from "@/components/ui";

type Props = {
  label: string;
  value: string;
  /** คืน false เมื่อบันทึกไม่ได้ ข้อความที่พิมพ์จะยังอยู่ */
  onSave: (next: string, seen: string) => Promise<boolean>;
  kind?: "title" | "text" | "long" | "date";
  readOnly?: boolean;
  required?: boolean;
  placeholder?: string;
  /** ฟอร์มหลายช่อง: มีป้ายชื่อและกรอบให้เห็นตลอด */
  framed?: boolean;
  /** มีป้ายชื่ออยู่ข้างช่องแล้ว */
  id?: string;
  /** รหัสของช่องนี้ ข้อความที่บันทึกไม่ได้จะรออยู่แม้สลับไปงานอื่น */
  keep?: string;
  onPaste?: React.ClipboardEventHandler;
};

/** ดูเป็นข้อความ แตะแล้วจึงเห็นช่อง */
const QUIET = "-mx-3 w-[calc(100%+1.5rem)] border-transparent bg-transparent px-3 hover:border-border read-only:hover:border-transparent";

/** ข้อความที่ยังบันทึกไม่ได้ รอให้เจ้าของเลือกว่าจะใช้ของใคร */
const unsaved = new Map<string, { text: string; seen: string }>();

const DATE_WAIT_MS = 700;

const halfTyped = (kind: string, text: string | null) => kind === "date" && Boolean(text) && Number(text!.slice(0, 4)) < 2000;

const changed = (text: string | null, seen: string, required?: boolean): text is string =>
  text !== null && text.trim() !== seen.trim() && !(required && !text.trim());

/** แก้ในที่: บันทึกเองเมื่อออกจากช่องหรือปิดแผง ไม่ต้องหาปุ่มบันทึก */
export function DraftField({ label, value, onSave, framed = false, kind = framed ? "text" : "title", readOnly, required, placeholder, onPaste, id: givenId, keep }: Props) {
  const ownId = useId();
  const id = givenId ?? (framed ? ownId : undefined);
  const [waiting] = useState(() => (keep ? unsaved.get(keep) : undefined));
  const [draft, setDraft] = useState<string | null>(waiting?.text ?? null);
  const [state, setState] = useState<"idle" | "saving" | "failed">(waiting ? "failed" : "idle");
  const seen = useRef(waiting?.seen ?? value);
  const failed = useRef(Boolean(waiting));
  const latest = useRef({ draft, value, onSave, required });
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => { latest.current = { draft, value, onSave, required }; });

  /** หลังบันทึกไม่ได้ จะส่งอีกครั้งเมื่อผู้ใช้กดเองเท่านั้น กันทับของคนอื่นโดยไม่รู้ตัว */
  async function commit(retry = false) {
    clearTimeout(timer.current);
    if (failed.current && !retry) return;
    if (failed.current) seen.current = latest.current.value;
    const text = latest.current.draft;
    if (halfTyped(kind, text) || !changed(text, seen.current, latest.current.required)) {
      failed.current = false;
      setState("idle");
      setDraft(null);
      return;
    }
    setState("saving");
    const before = seen.current;
    // ถือว่าส่งแล้ว ปิดแผงระหว่างรอจึงไม่ส่งซ้ำ
    seen.current = text;
    const ok = await latest.current.onSave(text, before);
    failed.current = !ok;
    if (!ok) seen.current = before;
    setState(ok ? "idle" : "failed");
    if (ok) setDraft((current) => (current === text ? null : current));
  }

  useEffect(() => {
    if (!keep) return;
    if (state === "failed" && draft !== null) unsaved.set(keep, { text: draft, seen: seen.current });
    else unsaved.delete(keep);
  }, [keep, state, draft]);

  useEffect(() => () => {
    // ปิดแผงทั้งที่ยังพิมพ์ค้าง
    clearTimeout(timer.current);
    const { draft: text, onSave: save, required: must } = latest.current;
    if (!failed.current && !halfTyped(kind, text) && changed(text, seen.current, must)) void save(text, seen.current);
  }, [kind]);

  function change(text: string) {
    if (draft === null) seen.current = value;
    latest.current.draft = text;
    setDraft(text);
    if (failed.current && value === seen.current) {
      // ไม่มีใครแก้ก่อน แค่ค่าเดิมใช้ไม่ได้ พิมพ์ใหม่แล้วบันทึกตามปกติ
      failed.current = false;
      setState("idle");
    }
    if (kind !== "date") return;
    // ปฏิทินบนมือถือไม่ออกจากช่องเอง จึงบันทึกเมื่อเลือกวันครบ
    clearTimeout(timer.current);
    if (!text || Number(text.slice(0, 4)) >= 2000) timer.current = setTimeout(() => void commit(), DATE_WAIT_MS);
  }

  if (framed && readOnly) {
    return (
      <div>
        <p className="text-sm text-muted">{label}</p>
        <p className="mt-0.5 whitespace-pre-wrap wrap-anywhere">{value || "-"}</p>
      </div>
    );
  }

  const props = { id, "aria-label": id ? undefined : label, placeholder, readOnly, onPaste, value: draft ?? value, "aria-busy": state === "saving", onBlur: () => void commit() };
  return (
    <div>
      {framed && <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>}
      {kind === "long"
        ? <Textarea {...props} rows={1} className={`${framed ? "min-h-24!" : `${QUIET} min-h-12!`} field-sizing-content resize-none! leading-relaxed`} onChange={(event) => change(event.target.value)} />
        : kind === "title"
          ? <textarea {...props} rows={1} maxLength={500} className={`${QUIET} field-sizing-content block min-h-11 w-full resize-none rounded-lg border py-1.5 text-xl font-semibold leading-snug placeholder:text-muted focus-visible:-outline-offset-1`} onChange={(event) => change(event.target.value.replace(/\s*\n\s*/g, " "))} onKeyDown={(event) => { if (event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.blur(); } }} />
          : <Input {...props} type={kind} disabled={kind === "date" && readOnly} className={kind === "date" ? "border-transparent bg-transparent hover:border-control disabled:border-transparent disabled:bg-transparent disabled:text-foreground" : undefined} onChange={(event) => change(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }} />}
      {state === "failed" && (
        <div role="alert" className="mt-1.5 rounded-xl bg-(--status-red-bg) px-3.5 py-2 text-sm text-(--status-red-fg)">
          <p>ยังไม่ได้บันทึก ค่าล่าสุดในระบบ: <span className="line-clamp-3 font-semibold wrap-anywhere">{value || "ว่าง"}</span></p>
          <button type="button" className="mr-4 min-h-11 font-semibold underline" onClick={() => void commit(true)}>ใช้ที่ฉันพิมพ์</button>
          <button type="button" className="min-h-11 font-semibold underline" onClick={() => { failed.current = false; setDraft(null); setState("idle"); }}>ใช้ค่าล่าสุด</button>
        </div>
      )}
    </div>
  );
}
