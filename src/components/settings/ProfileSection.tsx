"use client";

import { useRef, useState } from "react";
import { Camera } from "lucide-react";
import { FormError } from "@/components/form-ui";
import { Avatar, Button, Input, ProfileRoleBadges } from "@/components/ui";
import { ROLE_ASSIGN_LABELS } from "@/lib/constants";
import { neonRequest } from "@/lib/neon/client";
import { isAdmin } from "@/lib/permissions";
import { getProfileDisplayRoles } from "@/lib/profile-display";
import { DEFAULT_TEAM_BANKS } from "@/lib/team-banks";
import type { Profile } from "@/lib/types";
import { isImageFile, uploadFile } from "@/lib/upload";
import { Panel } from "./parts";

type Props = { profile: Profile; onChange: (profile: Profile) => void };
const saveMe = (data: Partial<Profile>) => neonRequest<{ profile: Profile }>("/api/neon/profiles", { method: "PATCH", body: JSON.stringify({ data }) });

export function ProfileSection({ profile, onChange }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function changeAvatar(event: React.ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    if (!file) return;
    if (!isImageFile(file.type)) return setError("อัปโหลดได้เฉพาะไฟล์รูป");
    if (file.size > 5 * 1024 * 1024) return setError("รูปต้องไม่เกิน 5 MB");
    setUploading(true);
    setError("");
    const uploaded = await uploadFile(file, "avatars");
    if (!uploaded.ok) setError(uploaded.error);
    else {
      try {
        onChange((await saveMe({ avatar_url: uploaded.url })).profile);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "บันทึกรูปโปรไฟล์ไม่สำเร็จ");
      }
    }
    setUploading(false);
    input.value = "";
  }

  return (
    <Panel title="โปรไฟล์ของฉัน" description="รูปและป้ายหน้าที่ที่ทีมเห็น" className="space-y-4 p-4">
      <FormError message={error} />
      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={profile.display_name} src={profile.avatar_url} size="lg" />
        <div className="min-w-0 flex-1 basis-40">
          <p className="truncate text-lg font-semibold">{profile.display_name}</p>
          <p className="text-sm text-muted">@{profile.username} · สิทธิ์ {ROLE_ASSIGN_LABELS[profile.role]}</p>
          <div className="mt-1.5"><ProfileRoleBadges profile={profile} size="xs" /></div>
        </div>
        <input ref={picker} type="file" accept="image/*" className="hidden" onChange={(event) => void changeAvatar(event)} />
        <Button variant="secondary" loading={uploading} onClick={() => picker.current?.click()}><Camera size={17} aria-hidden /> เปลี่ยนรูปโปรไฟล์</Button>
      </div>
      {!isAdmin(profile.role) && getProfileDisplayRoles(profile).includes("admin") && (
        <p className="rounded-lg bg-(--status-amber-bg) p-4 text-sm text-(--status-amber-fg)" role="status">มีป้าย Admin แต่สิทธิ์จริงคือ {ROLE_ASSIGN_LABELS[profile.role]} จึงยังจัดการทีมไม่ได้ ให้แอดมินคนอื่นเปลี่ยนสิทธิ์ให้</p>
      )}
      {!isAdmin(profile.role) && <p className="text-sm text-muted">ชื่อ สิทธิ์ และป้ายหน้าที่แก้ได้โดยแอดมิน</p>}
    </Panel>
  );
}

const usual = (profile: Profile) => DEFAULT_TEAM_BANKS[profile.username.toLowerCase().replace(/_.*$/, "")];

export function BankSection({ profile, onChange }: Props) {
  const [form, setForm] = useState(() => ({
    bank_name: profile.bank_name ?? usual(profile)?.bank_name ?? "",
    bank_account_number: profile.bank_account_number ?? usual(profile)?.bank_account_number ?? "",
    bank_account_name: profile.bank_account_name ?? usual(profile)?.bank_account_name ?? "",
  }));
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");
  const edit = (field: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => { setState("idle"); setForm({ ...form, [field]: event.target.value }); };

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setState("saving");
    setError("");
    try {
      await saveMe({ bank_name: form.bank_name.trim() || null, bank_account_number: form.bank_account_number.trim() || null, bank_account_name: form.bank_account_name.trim() || null });
      onChange({ ...profile, ...form });
      setState("saved");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "บันทึกบัญชีไม่สำเร็จ");
      setState("idle");
    }
  }

  return (
    <Panel title="บัญชีรับเงิน" description="ฝ่ายบัญชีและแอดมินใช้ตอนโอนเงินให้คุณ">
      <form onSubmit={(event) => void save(event)} className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2 empty:hidden"><FormError message={error} /></div>
        <Input label="ธนาคาร" placeholder="เช่น กรุงไทย" value={form.bank_name} onChange={edit("bank_name")} />
        <Input label="เลขบัญชี" placeholder="xxx-x-xxxxx-x" inputMode="numeric" value={form.bank_account_number} onChange={edit("bank_account_number")} />
        <div className="sm:col-span-2"><Input label="ชื่อบัญชี" placeholder="ชื่อที่โอนเข้า" value={form.bank_account_name} onChange={edit("bank_account_name")} /></div>
        <div className="flex items-center gap-4 sm:col-span-2">
          <Button type="submit" loading={state === "saving"} className="max-sm:flex-1">บันทึกบัญชี</Button>
          <p role="status" className="text-sm font-medium text-(--status-green-fg) empty:hidden">{state === "saved" && "บันทึกบัญชีแล้ว"}</p>
        </div>
      </form>
    </Panel>
  );
}
