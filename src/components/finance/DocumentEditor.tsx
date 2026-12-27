"use client";

import { useState } from "react";
import { Modal } from "@/components/ui";
import { FormError } from "@/components/form-ui";
import { InvoiceDocumentForm } from "@/components/InvoiceDocumentForm";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import type { Invoice } from "@/lib/extras-types";
import { documentPayload, invoiceToForm } from "@/lib/finance/document-form";
import { DOCUMENT_TYPE_LABELS, type DocumentFormData } from "@/lib/invoice-documents";
import { neonRequest } from "@/lib/neon/client";
import type { Client } from "@/lib/types";
import { useMoneyForm } from "./use-money-form";

/** สร้างเอกสารใหม่จาก start หรือแก้เอกสารเดิมจาก invoice */
export function DocumentEditor({ start, invoice, clients, onClose, onSaved }: { start?: DocumentFormData; invoice?: Invoice; clients: Client[]; onClose: () => void; onSaved: (invoice: Invoice) => void }) {
  const { confirm, toast } = useActionFeedback();
  const form = useMoneyForm();
  const [first] = useState(() => (invoice ? invoiceToForm(invoice) : start!));
  const [values, setValues] = useState(first);
  // ใบเก่าที่เคยเลือก "จ่ายแล้ว" เองโดยไม่ได้รับเงิน ยังเปลี่ยนกลับเป็นส่งแล้วได้
  const received = Boolean(invoice?.payments?.length);
  const name = DOCUMENT_TYPE_LABELS[values.document_type];

  async function close() {
    if (form.saving) return;
    if (values !== first && !(await confirm({ title: `ปิดโดยไม่บันทึก${name}`, message: "สิ่งที่กรอกไว้จะหายไป", confirmLabel: "ปิดโดยไม่บันทึก", danger: true }))) return;
    onClose();
  }

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    void form.run(async () => {
      const body = invoice ? { ...documentPayload(values), id: invoice.id, expected_updated_at: invoice.updated_at } : { ...documentPayload(values), id: form.id };
      const saved = await neonRequest<{ invoice: Invoice }>("/api/neon/invoices", { method: invoice ? "PATCH" : "POST", body: JSON.stringify(body) });
      toast(`บันทึก${name}แล้ว`);
      onSaved({ ...saved.invoice, client: clients.find((client) => client.id === saved.invoice.client_id) ?? null });
    });
  };

  return (
    <Modal open onClose={() => void close()} title={invoice ? `แก้ไข${name}` : `สร้าง${name}`}>
      <div className="space-y-4">
        <FormError message={form.error} />
        <InvoiceDocumentForm form={values} clients={clients} saving={form.saving} editing={Boolean(invoice)} received={received} onChange={setValues} onSubmit={submit} />
      </div>
    </Modal>
  );
}
