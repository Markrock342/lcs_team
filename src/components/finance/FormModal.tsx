"use client";

import { useState } from "react";
import { Modal } from "@/components/ui";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { FormStateContext, IDLE } from "./use-money-form";

/** dialog ของฟอร์มเงิน: ปิดระหว่างบันทึกไม่ได้ (เปิดใหม่แล้วจะได้รายการซ้ำ) และถามก่อนทิ้งข้อมูล */
export function FormModal({ title, onClose, children }: { title: string; onClose: () => void; children: (saving: boolean) => React.ReactNode }) {
  const { confirm } = useActionFeedback();
  const [state, setState] = useState(IDLE);

  async function close() {
    if (state.saving) return;
    if (state.dirty && !(await confirm({ title: "ปิดโดยไม่บันทึก", message: "สิ่งที่กรอกไว้จะหายไป", confirmLabel: "ปิดโดยไม่บันทึก", danger: true }))) return;
    onClose();
  }
  return (
    <Modal open size="lg" onClose={() => void close()} title={title}>
      <FormStateContext value={setState}>{children(state.saving)}</FormStateContext>
    </Modal>
  );
}
