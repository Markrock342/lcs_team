"use client";

import { useEffect, useState } from "react";
import { Plus, DollarSign, Eye, Printer, FileText, Pencil, Receipt, FileDown, Trash2, MoreHorizontal } from "lucide-react";
import { neonRequest } from "@/lib/neon/client";
import {
  Button,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  ListRow,
  MetricTile,
  Modal,
  Input,
  PageLoader,
  StatusStamp,
  type StatusTone,
} from "@/components/ui";
import { PageShell, PageHeader, FilterTabs } from "@/components/mobile-ui";
import { useRole } from "@/components/RoleProvider";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { formatBaht } from "@/lib/money";
import { LCSDocumentPreview, printDocument } from "@/components/LCSDocumentPreview";
import { DocumentScaler } from "@/components/DocumentScaler";
import { InvoiceDocumentForm } from "@/components/InvoiceDocumentForm";
import {
  INVOICE_STATUS_LABELS,
  type Invoice,
  type InvoiceStatus,
} from "@/lib/extras-types";
import {
  DOCUMENT_TEMPLATES,
  DOCUMENT_TYPE_LABELS,
  buildReceiptFromInvoice,
  computeAmountInWords,
  getReceiptSourceId,
  sumLineItems,
  type DocumentFormData,
  type DocumentType,
} from "@/lib/invoice-documents";
import { DOCUMENT_KITS } from "@/lib/document-kits";
import { logActivity, exportToCSV } from "@/lib/activity";
import { documentPdfFilename, exportDocumentPdf } from "@/lib/export-pdf";
import { syncInvoicePaymentToLedger } from "@/lib/accounting";
import type { Client } from "@/lib/types";

function invoiceToForm(inv: Invoice): DocumentFormData {
  return {
    document_type: (inv.document_type ?? "invoice") as DocumentType,
    client_id: inv.client_id,
    title: inv.title,
    doc_number: inv.doc_number ?? "",
    issue_date: inv.issue_date ?? new Date().toISOString().slice(0, 10),
    status: inv.status,
    due_date: inv.due_date ?? "",
    payment_method: inv.payment_method ?? "",
    notes: inv.notes ?? "",
    vat_amount: String(inv.vat_amount ?? 0),
    line_items: inv.line_items?.length
      ? inv.line_items
      : [{ description: inv.title, quantity: 1, unit: "หน่วย", unitPrice: inv.total_amount }],
    document_meta: (inv.document_meta as DocumentFormData["document_meta"]) ?? {},
  };
}

function findReceiptForInvoice(list: (Invoice & { client?: Client })[], invoiceId: string) {
  return list.find(
    (i) =>
      i.document_type === "receipt" && getReceiptSourceId(i.document_meta) === invoiceId
  );
}

function invoiceStatusTone(status: InvoiceStatus): StatusTone {
  if (status === "paid") return "green";
  if (status === "partial") return "amber";
  if (status === "overdue") return "red";
  if (status === "sent") return "blue";
  return "slate";
}

function buildPayload(form: DocumentFormData) {
  const subtotal = sumLineItems(form.line_items);
  const vat = parseFloat(form.vat_amount || "0") || 0;
  const total = subtotal + vat;
  return {
    payload: {
      client_id: form.client_id || null,
      title: form.title,
      total_amount: total,
      status: form.status as InvoiceStatus,
      due_date: form.due_date || null,
      notes: form.notes || null,
      document_type: form.document_type,
      doc_number: form.doc_number,
      issue_date: form.issue_date,
      payment_method: form.payment_method,
      amount_in_words: computeAmountInWords(total),
      vat_amount: vat,
      line_items: form.line_items,
      document_meta: form.document_meta,
    },
    total,
  };
}

export default function InvoicesPage() {
  const { can, canViewFinance } = useRole();
  const canEdit = can("manage_invoices");
  const { toast, confirm } = useActionFeedback();
  const [invoices, setInvoices] = useState<(Invoice & { client?: Client })[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [templateOpen, setTemplateOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [payModal, setPayModal] = useState<Invoice | null>(null);
  const [form, setForm] = useState<DocumentFormData | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [convertModal, setConvertModal] = useState<Invoice | null>(null);
  const [previewData, setPreviewData] = useState<{
    form: DocumentFormData;
    client?: Client | null;
  } | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("โอนเงิน / เงินสด");
  const [saving, setSaving] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [dbError, setDbError] = useState("");
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    load();
  }, []);

  async function load() {
    setLoadError("");
    try {
      const data = await neonRequest<{
        invoices: (Invoice & { client?: Client })[];
        clients: Client[];
      }>("/api/neon/invoices", { cache: "no-store" });
      setInvoices(data.invoices ?? []);
      setClients(data.clients ?? []);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "โหลดข้อมูลไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }

  const filtered = invoices.filter((i) =>
    typeFilter === "all"
      ? true
      : typeFilter === "proposal"
        ? (i.document_type === "proposal" || i.document_type === "quotation")
        : (i.document_type ?? "invoice") === typeFilter
  );
  const totalDocumentValue = filtered.reduce((sum, invoice) => sum + invoice.total_amount, 0);
  const totalPaid = filtered.reduce(
    (sum, invoice) => sum + (invoice.payments?.reduce((paid, payment) => paid + payment.amount, 0) ?? 0),
    0
  );

  function openTemplate(id: string) {
    const t =
      DOCUMENT_TEMPLATES.find((x) => x.id === id) ??
      DOCUMENT_KITS.find((x) => x.id === id);
    if (!t) return;
    setEditingId(null);
    setForm(t.build());
    setTemplateOpen(false);
    setFormOpen(true);
    setDbError("");
  }

  function openEdit(inv: Invoice) {
    setEditingId(inv.id);
    setForm(invoiceToForm(inv));
    setFormOpen(true);
    setDbError("");
  }

  function openReceiptFromInvoice(inv: Invoice, editFirst = false) {
    const receiptForm = buildReceiptFromInvoice(inv);
    if (editFirst) {
      setEditingId(null);
      setForm(receiptForm);
      setFormOpen(true);
      setConvertModal(null);
      setDbError("");
      return;
    }
    saveReceipt(receiptForm, inv.id);
  }

  async function saveReceipt(receiptForm: DocumentFormData, sourceInvoiceId: string) {
    setSaving(true);
    setDbError("");
    const { payload } = buildPayload(receiptForm);
    try {
      const { invoice: created } = await neonRequest<{ invoice: Invoice }>(
        "/api/neon/invoices",
        { method: "POST", body: JSON.stringify(payload) }
      );
      const source = invoices.find((i) => i.id === sourceInvoiceId);
      const sourceMeta = (source?.document_meta as Record<string, unknown>) ?? {};
      await neonRequest("/api/neon/invoices", {
        method: "PATCH",
        body: JSON.stringify({
          id: sourceInvoiceId,
          document_meta: {
            ...sourceMeta,
            receipt_id: created.id,
            receipt_doc_number: created.doc_number,
          },
        }),
      });
      await logActivity("create", "invoice", created.id, receiptForm.title, {
        type: "receipt",
        from_invoice: sourceInvoiceId,
      });
    } catch (error) {
      setSaving(false);
      setDbError(error instanceof Error ? error.message : "สร้างใบเสร็จไม่สำเร็จ");
      return;
    }

    setSaving(false);
    setConvertModal(null);
    setFormOpen(false);
    setForm(null);
    load();
  }

  function openPreview(inv: Invoice) {
    setPreviewData({ form: invoiceToForm(inv), client: inv.client });
    setPreviewOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setDbError("");

    const { payload } = buildPayload(form);

    const sourceInvoiceId = getReceiptSourceId(
      form.document_meta as Record<string, unknown>
    );

    let createdId: string | null = null;
    try {
      if (editingId) {
        await neonRequest("/api/neon/invoices", {
          method: "PATCH",
          body: JSON.stringify({ id: editingId, ...payload }),
        });
      } else {
        const { invoice: created } = await neonRequest<{ invoice: Invoice }>(
          "/api/neon/invoices",
          { method: "POST", body: JSON.stringify(payload) }
        );
        createdId = created.id;

        if (sourceInvoiceId && form.document_type === "receipt") {
          const source = invoices.find((i) => i.id === sourceInvoiceId);
          const sourceMeta = (source?.document_meta as Record<string, unknown>) ?? {};
          await neonRequest("/api/neon/invoices", {
            method: "PATCH",
            body: JSON.stringify({
              id: sourceInvoiceId,
              document_meta: {
                ...sourceMeta,
                receipt_id: created.id,
                receipt_doc_number: created.doc_number,
              },
            }),
          });
        }
      }
    } catch (error) {
      setSaving(false);
      setDbError(error instanceof Error ? error.message : "บันทึกเอกสารไม่สำเร็จ");
      return;
    }

    setSaving(false);

    if (editingId) {
      await logActivity("update", "invoice", editingId, form.title, {
        type: form.document_type,
      });
    } else {
      await logActivity("create", "invoice", createdId, form.title, {
        type: form.document_type,
      });
    }

    setFormOpen(false);
    setForm(null);
    setEditingId(null);
    setConvertModal(null);
    load();
  }

  async function addPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payModal || saving) return;
    setSaving(true);
    setDbError("");
    const amount = parseFloat(payAmount);

    const paidAt = new Date().toISOString().slice(0, 10);
    let payment: { id: string };
    let newStatus: InvoiceStatus;
    try {
      const result = await neonRequest<{
        payment: { id: string };
        status: InvoiceStatus;
      }>("/api/neon/invoices/payments", {
        method: "POST",
        body: JSON.stringify({
          invoice_id: payModal.id,
          amount,
          paid_at: paidAt,
          payment_method: payMethod || null,
        }),
      });
      payment = result.payment;
      newStatus = result.status;
    } catch (error) {
      setSaving(false);
      setDbError(error instanceof Error ? error.message : "บันทึกการชำระเงินไม่สำเร็จ");
      return;
    }
    if (!payment?.id) {
      setSaving(false);
      setDbError("บันทึกชำระแล้ว แต่ไม่พบเลขอ้างอิงรายการ");
      return;
    }

    const ledger = canViewFinance
      ? await syncInvoicePaymentToLedger({
          paymentId: payment.id,
          invoiceId: payModal.id,
          amount,
          paidAt,
          invoiceTitle: payModal.title,
          clientId: payModal.client_id,
          invoiceTotal: payModal.total_amount,
          invoiceVat: payModal.vat_amount,
          note: payMethod || null,
        })
      : { ok: true as const, id: null };
    if (!ledger.ok) {
      setSaving(false);
      setDbError(`บันทึกชำระแล้ว แต่ลงบัญชีไม่สำเร็จ: ${ledger.error}`);
      return;
    }

    const paidInvoice: Invoice = {
      ...payModal,
      status: newStatus,
      payment_method: payMethod || payModal.payment_method,
    };

    setPayModal(null);
    setPayAmount("");
    setSaving(false);

    const docType = (paidInvoice.document_type ?? "invoice") as DocumentType;
    const shouldOfferReceipt =
      newStatus === "paid" &&
      docType === "invoice" &&
      !findReceiptForInvoice(invoices, paidInvoice.id);

    await load();

    if (shouldOfferReceipt) {
      setConvertModal(paidInvoice);
    }
  }

  async function deleteInvoice(inv: Invoice) {
    const docType = (inv.document_type ?? "invoice") as DocumentType;
    const linkedReceipt =
      docType === "invoice" ? findReceiptForInvoice(invoices, inv.id) : undefined;

    let msg = `ลบ${DOCUMENT_TYPE_LABELS[docType]} "${inv.title}"?`;
    if (linkedReceipt) {
      msg += `\n(ใบเสร็จ ${linkedReceipt.doc_number} จะถูกลบด้วย)`;
    }
    if (!await confirm({
      title: "ลบเอกสาร",
      message: msg,
      confirmLabel: "ลบ",
      danger: true,
    })) return;

    try {
      if (linkedReceipt) {
        await neonRequest("/api/neon/invoices", {
          method: "DELETE",
          body: JSON.stringify({ id: linkedReceipt.id }),
        });
      }

      if (docType === "receipt") {
        const sourceId = getReceiptSourceId(inv.document_meta);
        if (sourceId) {
          const source = invoices.find((i) => i.id === sourceId);
          if (source) {
            const meta = { ...(source.document_meta as Record<string, unknown>) };
            delete meta.receipt_id;
            delete meta.receipt_doc_number;
            await neonRequest("/api/neon/invoices", {
              method: "PATCH",
              body: JSON.stringify({ id: sourceId, document_meta: meta }),
            });
          }
        }
      }

      await neonRequest("/api/neon/invoices", {
        method: "DELETE",
        body: JSON.stringify({ id: inv.id }),
      });
    } catch (error) {
      toast(error instanceof Error ? error.message : "ลบเอกสารไม่สำเร็จ");
      return;
    }

    await logActivity("delete", "invoice", inv.id, inv.title, { type: docType });
    load();
  }

  async function handleExportPdf() {
    if (!previewData) return;
    setExportingPdf(true);
    try {
      await exportDocumentPdf(
        "document-pdf-root",
        documentPdfFilename(previewData.form.doc_number, previewData.form.title)
      );
    } catch (err) {
      console.error(err);
      toast("ส่งออก PDF ไม่สำเร็จ — ลองอีกครั้ง");
    } finally {
      setExportingPdf(false);
    }
  }

  function exportInvoices() {
    exportToCSV(
      "documents.csv",
      ["ประเภท", "เลขที่", "ลูกค้า", "หัวข้อ", "ยอด", "สถานะ"],
      filtered.map((i) => [
        DOCUMENT_TYPE_LABELS[(i.document_type ?? "invoice") as DocumentType],
        i.doc_number ?? "",
        i.client?.name ?? "",
        i.title,
        String(i.total_amount),
        INVOICE_STATUS_LABELS[i.status],
      ])
    );
  }

  if (loading) {
    return <PageLoader label="กำลังโหลดเอกสาร..." />;
  }

  return (
    <PageShell width="wide">
      <PageHeader
        title="เอกสารการเงิน"
        description={
          canEdit
            ? "ใบแจ้งหนี้ ใบเสร็จ และเอกสารเสนอราคา"
            : "ดูเอกสารได้อย่างเดียว"
        }
        action={
          canEdit ? (
            <Button onClick={() => setTemplateOpen(true)}>
              <Plus size={18} /> สร้างเอกสาร
            </Button>
          ) : undefined
        }
      />

      {loadError && <ErrorState description={loadError} onRetry={load} />}

      <Card>
        <CardHeader title="ภาพรวมเอกสาร" description="ยอดตามประเภทที่เลือก" />
        <div className="grid grid-cols-2 gap-3 p-4 lg:grid-cols-4">
          <MetricTile label="เอกสาร" value={`${filtered.length} รายการ`} icon={<FileText size={18} />} />
          <MetricTile label="มูลค่ารวม" value={formatBaht(totalDocumentValue)} />
          <MetricTile label="รับชำระแล้ว" value={formatBaht(totalPaid)} />
          <MetricTile label="คงค้าง" value={formatBaht(Math.max(totalDocumentValue - totalPaid, 0))} />
        </div>
      </Card>

      <Card>
        <CardHeader
          title="รายการเอกสาร"
          description={`${filtered.length} รายการ`}
          action={
            <button type="button" onClick={exportInvoices} className="inline-flex min-h-10 items-center gap-2 px-2 text-sm font-medium text-accent hover:underline">
              <FileDown size={16} /> ส่งออก CSV
            </button>
          }
        />
        <div className="border-b border-border p-4">
          <FilterTabs
            active={typeFilter}
            onChange={setTypeFilter}
            tabs={[
              { key: "all", label: "ทั้งหมด", count: invoices.length },
              { key: "invoice", label: "ใบแจ้งหนี้", count: invoices.filter((i) => (i.document_type ?? "invoice") === "invoice").length },
              { key: "receipt", label: "ใบเสร็จ", count: invoices.filter((i) => i.document_type === "receipt").length },
              { key: "proposal", label: "เสนอราคา", count: invoices.filter((i) => i.document_type === "proposal" || i.document_type === "quotation").length },
              { key: "agreement", label: "สัญญา", count: invoices.filter((i) => i.document_type === "agreement").length },
            ]}
          />
        </div>
        <div className="divide-y divide-border">
        {filtered.map((inv) => {
          const paid = inv.payments?.reduce((s, p) => s + p.amount, 0) ?? 0;
          const docType = (inv.document_type ?? "invoice") as DocumentType;
          const linkedReceipt =
            docType === "invoice" ? findReceiptForInvoice(invoices, inv.id) : undefined;

          return (
            <ListRow
              key={inv.id}
              stack
              leading={<span className="hidden size-9 items-center justify-center rounded-xl bg-surface-soft text-muted sm:flex"><FileText size={18} /></span>}
              title={
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="basis-full line-clamp-2 wrap-anywhere sm:basis-auto">{inv.title}</span>
                  <StatusStamp label={DOCUMENT_TYPE_LABELS[docType]} tone="blue" />
                  <StatusStamp label={INVOICE_STATUS_LABELS[inv.status]} tone={invoiceStatusTone(inv.status)} />
                </div>
              }
              description={
                <span className="block wrap-anywhere">
                  <span className="mb-0.5 block text-base font-semibold tabular-nums text-foreground sm:hidden">{formatBaht(inv.total_amount)}</span>
                  {[inv.doc_number, inv.client?.name, linkedReceipt?.doc_number ? `ใบเสร็จ ${linkedReceipt.doc_number}` : null].filter(Boolean).join(" · ")}
                  {paid > 0 ? ` · ชำระแล้ว ${formatBaht(paid)}` : ""}
                </span>
              }
              trailing={
                <div className="flex items-center gap-2 shrink-0">
                  <span className="hidden min-w-28 text-right font-semibold tabular-nums sm:block">
                    {formatBaht(inv.total_amount)}
                  </span>
                  {canEdit &&
                    inv.status !== "paid" &&
                    (docType === "invoice" || docType === "receipt") && (
                      <Button
                        onClick={() => {
                          setPayModal(inv);
                          const paidAmt =
                            inv.payments?.reduce((s, p) => s + p.amount, 0) ?? 0;
                          setPayAmount(String(Math.max(inv.total_amount - paidAmt, 0)));
                          setPayMethod(inv.payment_method || "โอนเงิน / เงินสด");
                        }}
                        className="px-3"
                      >
                        <DollarSign size={16} />
                        <span className="ml-1.5 sm:hidden lg:inline">รับเงิน</span>
                      </Button>
                    )}
                  <Button variant="secondary" onClick={() => openPreview(inv)} className="px-3">
                    <Eye size={16} />
                    <span className="ml-1.5">ดู</span>
                  </Button>
                  {canEdit && (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setMenuOpenId(menuOpenId === inv.id ? null : inv.id)
                      }
                      className="flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-border hover:bg-card-hover text-muted touch-manipulation"
                      title="เมนู"
                      aria-label="เมนูเอกสาร"
                    >
                      <MoreHorizontal size={18} />
                    </button>
                    {menuOpenId === inv.id && (
                      <>
                        <div
                          className="fixed inset-0 z-40"
                          onClick={() => setMenuOpenId(null)}
                        />
                        <div className="absolute right-0 top-full mt-1 z-50 min-w-40 bg-card border border-border rounded-xl shadow-xl py-1 text-sm">
                          <button
                            type="button"
                            className="w-full flex items-center gap-2 px-3 py-2 hover:bg-card-hover text-left"
                            onClick={() => {
                              setMenuOpenId(null);
                              openEdit(inv);
                            }}
                          >
                            <Pencil size={15} /> แก้ไข
                          </button>
                          {inv.status !== "paid" && docType === "invoice" && (
                            <button
                              type="button"
                              className="w-full flex items-center gap-2 px-3 py-2 hover:bg-card-hover text-left"
                              onClick={() => {
                                setMenuOpenId(null);
                                setPayModal(inv);
                                setPayAmount("");
                                setPayMethod(inv.payment_method || "โอนเงิน / เงินสด");
                              }}
                            >
                              <DollarSign size={15} /> บันทึกชำระ
                            </button>
                          )}
                          {docType === "invoice" &&
                            inv.status === "paid" &&
                            !linkedReceipt && (
                              <button
                                type="button"
                                className="w-full flex items-center gap-2 px-3 py-2 hover:bg-card-hover text-left"
                                onClick={() => {
                                  setMenuOpenId(null);
                                  openReceiptFromInvoice(inv, true);
                                }}
                              >
                                <Receipt size={15} /> สร้างใบเสร็จ
                              </button>
                            )}
                          <button
                            type="button"
                            className="w-full flex items-center gap-2 px-3 py-2 hover:bg-(--status-red-bg) text-(--status-red-fg) text-left"
                            onClick={() => {
                              setMenuOpenId(null);
                              deleteInvoice(inv);
                            }}
                          >
                            <Trash2 size={15} /> ลบ
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                  )}
                </div>
              }
            />
          );
        })}
        {filtered.length === 0 && (
          <EmptyState
            icon={<FileText size={24} />}
            title="ยังไม่มีเอกสาร"
            description={canEdit ? "สร้างเอกสารใหม่เพื่อเริ่มงาน" : "ยังไม่มีเอกสารในประเภทนี้"}
            action={canEdit ? <Button onClick={() => setTemplateOpen(true)}><Plus size={16} /> สร้างเอกสาร</Button> : undefined}
          />
        )}
        </div>
      </Card>

      {/* เลือก template */}
      <Modal open={templateOpen} onClose={() => setTemplateOpen(false)} title="เลือกเทมเพลต">
        <div className="space-y-2">
          {[
            ...DOCUMENT_TEMPLATES,
            ...DOCUMENT_KITS.map((kit) => ({ id: kit.id, label: kit.name })),
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => openTemplate(t.id)}
              className="w-full flex items-center gap-3 p-4 rounded-xl border border-border hover:bg-card-hover text-left transition-colors"
            >
              <FileText className="text-accent shrink-0" size={22} />
              <span className="font-medium text-sm">{t.label}</span>
            </button>
          ))}
        </div>
      </Modal>

      {/* ฟอร์มกรอก */}
      <Modal
        open={formOpen && !!form}
        onClose={() => {
          setFormOpen(false);
          setForm(null);
          setEditingId(null);
        }}
        title={
          form
            ? editingId
              ? `แก้ไข${DOCUMENT_TYPE_LABELS[form.document_type]}`
              : `สร้าง${DOCUMENT_TYPE_LABELS[form.document_type]}`
            : "สร้างเอกสาร"
        }
      >
        {dbError && (
          <ErrorState title="บันทึกเอกสารไม่สำเร็จ" description={dbError} />
        )}
        {form && (
          <InvoiceDocumentForm
            form={form}
            clients={clients}
            saving={saving}
            editing={!!editingId}
            onChange={setForm}
            onSubmit={handleSave}
          />
        )}
      </Modal>

      {/* Preview + Print */}
      <Modal
        open={previewOpen && !!previewData}
        onClose={() => setPreviewOpen(false)}
        title="ตัวอย่างเอกสาร"
      >
        <div className="space-y-3">
          <div className="flex gap-2 justify-end print:hidden flex-wrap">
            <Button variant="secondary" onClick={() => setPreviewOpen(false)}>
              ปิด
            </Button>
            <Button variant="secondary" onClick={() => printDocument()}>
              <Printer size={16} /> พิมพ์
            </Button>
            <Button loading={exportingPdf} onClick={handleExportPdf}>
              <FileDown size={16} /> ส่งออก PDF
            </Button>
          </div>
          <div
            id="document-print-area"
            className="rounded-xl overflow-hidden border border-border max-h-[65vh] overflow-y-auto"
          >
            {previewData && (
              <DocumentScaler>
              <div id="document-pdf-root">
                <LCSDocumentPreview
                  data={{
                    ...previewData.form,
                    total_amount: sumLineItems(previewData.form.line_items),
                    amount_in_words: computeAmountInWords(
                      sumLineItems(previewData.form.line_items) +
                        (parseFloat(previewData.form.vat_amount) || 0)
                    ),
                  }}
                  client={previewData.client}
                />
              </div>
              </DocumentScaler>
            )}
          </div>
        </div>
      </Modal>

      <Modal open={!!payModal} onClose={() => setPayModal(null)} title="บันทึกการชำระเงิน">
        <form onSubmit={addPayment} className="space-y-4">
          {dbError && (
            <ErrorState title="บันทึกการชำระไม่สำเร็จ" description={dbError} />
          )}
          <p className="text-sm text-muted">
            {payModal?.title} — {payModal ? formatBaht(payModal.total_amount) : ""}
          </p>
          <Input
            label="จำนวนเงิน (บาท)"
            type="number"
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
            required
          />
          <Input
            label="ช่องทางชำระ"
            value={payMethod}
            onChange={(e) => setPayMethod(e.target.value)}
            placeholder="เช่น โอนธนาคาร"
          />
          <Button type="submit" loading={saving} className="w-full">
            บันทึก
          </Button>
        </form>
      </Modal>

      <Modal
        open={!!convertModal}
        onClose={() => {
          setConvertModal(null);
          setDbError("");
        }}
        title="ชำระครบแล้ว — สร้างใบเสร็จ?"
      >
        {convertModal && (
          <div className="space-y-4">
            {dbError && (
              <ErrorState title="สร้างใบเสร็จไม่สำเร็จ" description={dbError} />
            )}
            <p className="text-sm text-muted">
            {convertModal.title} · {formatBaht(convertModal.total_amount)}
              <br />
              ต้องการสร้างใบเสร็จรับเงินจากใบแจ้งหนี้นี้หรือไม่?
            </p>
            <div className="flex flex-col gap-2">
              <Button
                loading={saving}
                onClick={() => openReceiptFromInvoice(convertModal)}
                className="w-full"
              >
                <Receipt size={16} /> สร้างใบเสร็จทันที
              </Button>
              <Button
                variant="secondary"
                onClick={() => openReceiptFromInvoice(convertModal, true)}
                className="w-full"
              >
                แก้ไขก่อนบันทึก
              </Button>
              <Button variant="secondary" onClick={() => setConvertModal(null)} className="w-full">
                ข้าม
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </PageShell>
  );
}
