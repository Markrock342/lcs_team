"use client";

import { useState } from "react";
import { FileDown, Pencil, Printer } from "lucide-react";
import { DocumentScaler } from "@/components/DocumentScaler";
import { LCSDocumentPreview, printDocument } from "@/components/LCSDocumentPreview";
import { Button, Modal } from "@/components/ui";
import { FormError } from "@/components/form-ui";
import { documentPdfFilename, exportDocumentPdf } from "@/lib/export-pdf";
import type { Invoice } from "@/lib/extras-types";
import { invoiceToForm, previewOf } from "@/lib/finance/document-form";
import { DOCUMENT_TYPE_LABELS } from "@/lib/invoice-documents";

/** ปุ่มและแผ่นเอกสาร ใช้ทั้งในหน้าต่างและแผงข้างรายการ */
export function DocumentSheet({ invoice, onEdit, docked = false }: { invoice: Invoice; onEdit: () => void; docked?: boolean }) {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const form = invoiceToForm(invoice);

  async function savePdf() {
    setExporting(true);
    setError("");
    try {
      await exportDocumentPdf("document-pdf-root", documentPdfFilename(form.doc_number, form.title));
    } catch (cause) {
      console.error("[finance] export document", cause);
      setError("สร้างไฟล์ PDF ไม่สำเร็จ กดพิมพ์แล้วเลือกบันทึกเป็น PDF แทนได้");
    } finally {
      setExporting(false);
    }
  }

  return (
      <div className="space-y-3">
        <FormError message={error} />
        <div className={`flex flex-wrap gap-2 print:hidden ${docked ? "" : "[&>button]:flex-1"}`}>
          <Button variant="secondary" onClick={onEdit}><Pencil size={16} aria-hidden /> แก้ไข</Button>
          <Button variant="secondary" onClick={printDocument}><Printer size={16} aria-hidden /> พิมพ์</Button>
          <Button loading={exporting} onClick={() => void savePdf()}><FileDown size={16} aria-hidden /> บันทึก PDF</Button>
        </div>
        <div id="document-print-area" role="region" aria-label="หน้าเอกสาร" tabIndex={0} className={`overflow-y-auto rounded-lg border border-border bg-surface-soft ${docked ? "max-h-[calc(100dvh-13rem)]" : "max-h-[65vh]"}`}>
          <DocumentScaler><div id="document-pdf-root" className="mx-auto"><LCSDocumentPreview data={previewOf(form)} client={invoice.client} /></div></DocumentScaler>
        </div>
      </div>
  );
}

export function DocumentPreview({ invoice, onEdit, onClose }: { invoice: Invoice; onEdit: () => void; onClose: () => void }) {
  const form = invoiceToForm(invoice);
  return <Modal open size="lg" onClose={onClose} title={`${DOCUMENT_TYPE_LABELS[form.document_type]} ${form.doc_number}`.trim()}><DocumentSheet invoice={invoice} onEdit={onEdit} /></Modal>;
}
