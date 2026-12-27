"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { uploadFile } from "@/lib/upload";

export type FormState = { saving: boolean; dirty: boolean };
export const IDLE: FormState = { saving: false, dirty: false };
/** ฟอร์มบอก dialog ว่ากำลังบันทึกหรือมีข้อมูลค้าง เพื่อไม่ให้ปิดกลางทาง */
export const FormStateContext = createContext<((state: FormState) => void) | null>(null);

/** ใช้ร่วมทุกฟอร์มเงิน: รหัสเดิมตลอดอายุฟอร์ม กดซ้ำหรือลองใหม่จึงไม่ได้รายการซ้ำ */
export function useMoneyForm(dirty = false) {
  const [id] = useState(() => crypto.randomUUID());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const busyRef = useRef(false);
  const uploadedRef = useRef<{ file: File; url: string } | null>(null);

  const report = useContext(FormStateContext);
  useEffect(() => {
    report?.({ saving, dirty });
    return () => report?.(IDLE);
  }, [report, saving, dirty]);

  async function run(work: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setSaving(true);
    setError("");
    try {
      await work();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ ลองอีกครั้ง");
    } finally {
      busyRef.current = false;
      setSaving(false);
    }
  }

  /** ไฟล์ที่ขึ้นไปแล้วไม่ส่งซ้ำเมื่อกดบันทึกอีกรอบ */
  async function sendSlip(file: File | null, folder: "payouts" | "accounting") {
    if (!file) return { slip_url: null, slip_file_name: null };
    if (uploadedRef.current?.file !== file) {
      const result = await uploadFile(file, folder);
      if (!result.ok) throw new Error(result.error);
      uploadedRef.current = { file, url: result.url };
    }
    return { slip_url: uploadedRef.current.url, slip_file_name: file.name };
  }

  return { id, saving, error, run, sendSlip };
}
