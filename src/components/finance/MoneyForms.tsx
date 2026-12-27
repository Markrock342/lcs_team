"use client";

import { useState } from "react";
import { AccountingEntryForm, type AccountingEntryFormData } from "@/components/AccountingEntryForm";
import { FormError } from "@/components/form-ui";
import { QuickFundForm } from "@/components/QuickFundForm";
import { QuickPayoutForm } from "@/components/QuickPayoutForm";
import { useRole } from "@/components/RoleProvider";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import type { AccountingCategory, AccountingEntryType, AccountingTransaction } from "@/lib/extras-types";
import { DEFAULT_EXPENSE_CATEGORY, DEFAULT_INCOME_CATEGORY } from "@/lib/finance";
import { formatBaht } from "@/lib/money";
import { neonRequest } from "@/lib/neon/client";
import { sendNotification } from "@/lib/notifications";
import { thaiDay } from "@/lib/thai-date";
import type { Client, Profile } from "@/lib/types";
import { useMoneyForm } from "./use-money-form";

/** ข้อมูลประกอบฟอร์มบัญชี โหลดเมื่อเปิดฟอร์มหรือแท็บที่ใช้เท่านั้น */
export type Books = { categories: AccountingCategory[]; members: Profile[]; clients: Client[] };

const post = (resource: string, data: unknown) => neonRequest("/api/neon/accounting", { method: "POST", body: JSON.stringify({ resource, data }) });

export function PayTeam({ books, payeeId, onDone }: { books: Books; payeeId?: string; onDone: () => void }) {
  const { profile } = useRole();
  const { toast } = useActionFeedback();
  const [first] = useState(() => ({ payee_id: payeeId ?? "", amount: "", description: "", paid_at: thaiDay(), notes: "" }));
  const [values, setValues] = useState(first);
  const [slip, setSlip] = useState<File | null>(null);
  const form = useMoneyForm(values !== first || slip !== null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    void form.run(async () => {
      const amount = parseFloat(values.amount);
      await post("payout", { ...values, id: form.id, amount, ...(await form.sendSlip(slip, "payouts")) });
      if (values.payee_id !== profile?.id) {
        // ผู้รับเงินส่วนใหญ่ไม่มีสิทธิ์เปิดหน้าการเงิน จึงพาไปหน้าการแจ้งเตือน
        void sendNotification({ userId: values.payee_id, title: "ได้รับเงินจากทีม", body: `${profile?.display_name ?? "ทีม"} โอน ${formatBaht(amount)} · ${values.description.trim()}`, link: "/notifications", kind: "system" });
      }
      toast(`บันทึกการโอน ${formatBaht(amount)} แล้ว`);
      onDone();
    });
  };
  return <div className="space-y-4"><FormError message={form.error} /><QuickPayoutForm form={values} members={books.members} slipFile={slip} saving={form.saving} onChange={setValues} onSlipChange={setSlip} onSubmit={submit} /></div>;
}

export function ReceiveFund({ books, onDone }: { books: Books; onDone: () => void }) {
  const { toast } = useActionFeedback();
  const [first] = useState(() => ({ contributor_id: "", amount: "", description: "เก็บเงินกองกลาง", paid_at: thaiDay(), notes: "" }));
  const [values, setValues] = useState(first);
  const [slip, setSlip] = useState<File | null>(null);
  const form = useMoneyForm(values !== first || slip !== null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    void form.run(async () => {
      const amount = parseFloat(values.amount);
      await post("fund", { ...values, id: form.id, amount, ...(await form.sendSlip(slip, "payouts")) });
      toast(`บันทึกเงินเข้ากองกลาง ${formatBaht(amount)} แล้ว`);
      onDone();
    });
  };
  return <div className="space-y-4"><FormError message={form.error} /><QuickFundForm form={values} members={books.members} slipFile={slip} saving={form.saving} onChange={setValues} onSlipChange={setSlip} onSubmit={submit} /></div>;
}

function defaultCategory(categories: AccountingCategory[], type: AccountingEntryType) {
  const preferred = type === "income" ? DEFAULT_INCOME_CATEGORY : DEFAULT_EXPENSE_CATEGORY;
  return (categories.find((category) => category.slug === preferred) ?? categories.find((category) => category.type === type))?.slug ?? "";
}

function startValues(books: Books, type: AccountingEntryType, entry?: AccountingTransaction): AccountingEntryFormData {
  return {
    type: entry?.type ?? type,
    amount: entry ? String(entry.amount) : "",
    transaction_date: entry?.transaction_date.slice(0, 10) ?? thaiDay(),
    category_slug: entry?.category?.slug ?? defaultCategory(books.categories, type),
    description: entry?.description ?? "",
    member_id: entry?.member_id ?? "",
    client_id: entry?.client_id ?? "",
    vat_amount: entry?.vat_amount ? String(entry.vat_amount) : "",
    notes: entry?.notes ?? "",
  };
}

/** รายรับหรือค่าใช้จ่ายที่ไม่ได้ผูกกับใบแจ้งหนี้ และใช้แก้รายการเดิม */
export function EntryForm({ books, type, entry: opened, onDone }: { books: Books; type: AccountingEntryType; entry?: AccountingTransaction; onDone: () => void }) {
  const { toast } = useActionFeedback();
  // จำรายการตอนเปิดฟอร์ม ถ้ามีคนแก้ระหว่างนั้น server จะเทียบเวลาแล้วไม่ให้ทับ
  const [entry] = useState(opened);
  const [first] = useState(() => startValues(books, type, entry));
  const [values, setValues] = useState(first);
  const [slip, setSlip] = useState<File | null>(null);
  const form = useMoneyForm(values !== first || slip !== null);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    void form.run(async () => {
      const sent = await form.sendSlip(slip, "accounting");
      const data = { ...values, amount: parseFloat(values.amount), vat_amount: values.vat_amount || 0, ...(slip || !entry ? sent : { slip_url: entry.slip_url, slip_file_name: entry.slip_file_name }) };
      if (entry) await neonRequest("/api/neon/accounting", { method: "PATCH", body: JSON.stringify({ id: entry.id, data, expected_updated_at: entry.updated_at }) });
      else await post("transaction", { ...data, id: form.id });
      toast(entry ? "บันทึกการแก้ไขแล้ว" : `บันทึก${type === "income" ? "รายรับ" : "ค่าใช้จ่าย"} ${formatBaht(data.amount)} แล้ว`);
      onDone();
    });
  };
  return (
    <div className="space-y-4">
      <FormError message={form.error} />
      <AccountingEntryForm
        form={values}
        categories={books.categories}
        members={books.members}
        clients={books.clients}
        slipFile={slip}
        saving={form.saving}
        editing={Boolean(entry)}
        locked={Boolean(entry?.source_type)}
        existingSlipUrl={entry?.slip_url}
        existingSlipFileName={entry?.slip_file_name}
        onChange={setValues}
        onSlipChange={setSlip}
        onSubmit={submit}
      />
    </div>
  );
}
