"use client";

import { Button, Input, Select, Textarea } from "@/components/ui";
import {
  AmountField,
  FormActions,
  FormDisclosure,
  SlipField,
} from "@/components/form-ui";
import { formatBaht } from "@/lib/money";
import { thaiDay } from "@/lib/thai-date";
import { AccountingCategorySelect } from "@/components/AccountingCategorySelect";
import type {
  AccountingCategory,
  AccountingEntryType,
} from "@/lib/extras-types";
import type { Client, Profile } from "@/lib/types";

export type AccountingEntryFormData = {
  type: AccountingEntryType;
  amount: string;
  transaction_date: string;
  category_slug: string;
  description: string;
  member_id: string;
  client_id: string;
  vat_amount: string;
  notes: string;
};

type Props = {
  form: AccountingEntryFormData;
  categories: AccountingCategory[];
  members: Profile[];
  clients: Client[];
  slipFile: File | null;
  saving: boolean;
  editing?: boolean;
  /** รายการที่มาจากการรับหรือโอนเงิน แก้ได้แค่หลักฐานกับหมายเหตุ */
  locked?: boolean;
  existingSlipUrl?: string | null;
  existingSlipFileName?: string | null;
  onChange: (form: AccountingEntryFormData) => void;
  onSlipChange: (file: File | null) => void;
  onSubmit: (e: React.FormEvent) => void;
};

export function AccountingEntryForm({
  form,
  categories,
  members,
  clients,
  slipFile,
  saving,
  editing = false,
  locked = false,
  existingSlipUrl,
  existingSlipFileName,
  onChange,
  onSlipChange,
  onSubmit,
}: Props) {
  const amount = parseFloat(form.amount);
  const validAmount = Number.isFinite(amount) && amount > 0;
  const hasExtra =
    !!form.member_id || !!form.client_id || !!form.notes || (parseFloat(form.vat_amount) || 0) > 0;

  return (
    <div className="@container">
    <form onSubmit={onSubmit} className="grid gap-5 @2xl:grid-cols-2 @2xl:gap-x-8">
      <div className="min-w-0 space-y-5">
      {locked ? (
        <p className="rounded-2xl bg-surface-soft p-4 text-sm">
          <span className="block text-base font-semibold wrap-anywhere">{form.description} · {formatBaht(amount)}</span>
          รายการนี้มาจากการรับหรือโอนเงิน แก้ได้เฉพาะหลักฐานและหมายเหตุ ถ้ายอดผิดให้ยกเลิกแล้วบันทึกใหม่
        </p>
      ) : (
        <>
          <AmountField
            label="จำนวนเงิน"
            tone={form.type === "income" ? "income" : "expense"}
            value={form.amount}
            onChange={(amount) => onChange({ ...form, amount })}
          />

          <Input
            label="รายการ"
            value={form.description}
            onChange={(e) => onChange({ ...form, description: e.target.value })}
            placeholder={form.type === "income" ? "เช่น ดอกเบี้ยธนาคาร" : "เช่น ค่าโปรแกรมรายเดือน"}
            maxLength={500}
            enterKeyHint="next"
            required
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <AccountingCategorySelect
              categories={categories}
              type={form.type}
              value={form.category_slug}
              onChange={(category_slug) => onChange({ ...form, category_slug })}
            />
            <Input
              label="วันที่"
              type="date"
              max={thaiDay()}
              value={form.transaction_date}
              onChange={(e) => onChange({ ...form, transaction_date: e.target.value })}
              required
            />
          </div>
        </>
      )}

      </div>
      <div className="min-w-0 space-y-5">
      <SlipField
        label="หลักฐาน (ไม่บังคับ)"
        file={slipFile}
        onChange={onSlipChange}
        existingName={existingSlipUrl ? existingSlipFileName ?? "มีไฟล์เดิมแนบอยู่" : null}
        emptyText="แตะเพื่อเลือกรูปหรือ PDF"
      />

      <FormDisclosure
        title={locked ? "หมายเหตุ" : "VAT ลูกค้า สมาชิก และหมายเหตุ"}
        defaultOpen={hasExtra}
      >
        {!locked && <>
        <Input
          label="VAT (บาท)"
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          placeholder="0"
          value={form.vat_amount}
          onChange={(e) => onChange({ ...form, vat_amount: e.target.value })}
        />
        <Select
          label="สมาชิกที่เกี่ยวข้อง"
          value={form.member_id}
          onChange={(e) => onChange({ ...form, member_id: e.target.value })}
        >
          <option value="">ไม่ระบุ</option>
          {members.map((member) => (
            <option key={member.id} value={member.id}>
              {member.display_name}
            </option>
          ))}
        </Select>
        <Select
          label="ลูกค้าที่เกี่ยวข้อง"
          value={form.client_id}
          onChange={(e) => onChange({ ...form, client_id: e.target.value })}
        >
          <option value="">ไม่ระบุ</option>
          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.name}
            </option>
          ))}
        </Select>
        </>}
        <Textarea
          label="หมายเหตุ"
          value={form.notes}
          onChange={(e) => onChange({ ...form, notes: e.target.value })}
          rows={2}
        />
      </FormDisclosure>

      </div>
      <div className="contents [&>*]:@2xl:col-span-2">
      <FormActions
        summary={
          validAmount
            ? `${form.type === "income" ? "เงินเข้า" : "เงินออก"} · ${formatBaht(amount)}`
            : undefined
        }
      >
        <Button type="submit" loading={saving}>
          {editing ? "บันทึกการแก้ไข" : "บันทึกรายการ"}
        </Button>
      </FormActions>
      </div>
    </form>
    </div>
  );
}
