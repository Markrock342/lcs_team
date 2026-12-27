"use client";

import { ArrowRight, Copy, HandCoins, Users } from "lucide-react";
import { Avatar, Button, EmptyState } from "@/components/ui";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import type { TeamPayout } from "@/lib/extras-types";
import { formatBaht } from "@/lib/money";
import { hasBankInfo } from "@/lib/team-banks";
import { shortDay } from "@/lib/thai-date";
import type { Profile } from "@/lib/types";

/** บัญชีรับโอนของทีม คัดลอกเลขหรือกดจ่ายได้จากแถวเดียวกัน */
export function BanksTab({ members, payouts, today, onPay }: { members: Profile[]; payouts: TeamPayout[]; today: string; onPay: (memberId: string) => void }) {
  const { toast } = useActionFeedback();
  const sorted = [...members].sort((a, b) => Number(hasBankInfo(b)) - Number(hasBankInfo(a)));

  async function copy(member: Profile) {
    try {
      await navigator.clipboard.writeText(member.bank_account_number ?? "");
      toast(`คัดลอกเลขบัญชีของ ${member.display_name} แล้ว`);
    } catch {
      toast("คัดลอกไม่สำเร็จ กดค้างที่เลขบัญชีเพื่อคัดลอกเอง");
    }
  }

  if (!members.length) return <EmptyState icon={<Users size={26} />} title="ยังไม่มีสมาชิก" description="เชิญสมาชิกเข้าทีมก่อน แล้วให้แต่ละคนใส่บัญชีรับโอนในหน้าตั้งค่า" />;
  return (
    <div className="space-y-6">
      <ul className="stagger space-y-2.5" aria-label="บัญชีรับโอนของทีม">
        {sorted.map((member) => (
          <li key={member.id} className="ticket-card flex flex-wrap items-center gap-x-4 gap-y-3 p-4">
            <span className="flex min-w-0 flex-1 basis-52 items-center gap-3">
              <Avatar name={member.display_name} src={member.avatar_url} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{member.display_name}</span>
                {hasBankInfo(member)
                  ? <span className="block text-sm text-muted wrap-anywhere">{member.bank_name} · {member.bank_account_name}</span>
                  : <span className="block text-sm text-(--status-amber-fg)">ยังไม่ใส่บัญชีรับโอนในหน้าตั้งค่า</span>}
              </span>
            </span>
            {hasBankInfo(member) && (
              <span className="flex flex-wrap items-center gap-2">
                <span className="select-all font-mono text-lg font-semibold tabular-nums">{member.bank_account_number}</span>
                <Button variant="ghost" onClick={() => void copy(member)} aria-label={`คัดลอกเลขบัญชีของ ${member.display_name}`}><Copy size={16} aria-hidden /> คัดลอก</Button>
                <Button variant="secondary" onClick={() => onPay(member.id)} aria-label={`จ่ายเงินให้ ${member.display_name}`}><HandCoins size={16} aria-hidden /> จ่ายเงิน</Button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {payouts.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-semibold">โอนล่าสุด</h2>
          <ul className="divide-y divide-border">
            {payouts.map((payout) => (
              <li key={payout.id} className="flex items-center gap-3 py-3">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 font-medium">{payout.payer?.display_name ?? "ไม่ระบุ"}<ArrowRight size={15} aria-label="โอนให้" className="text-muted" />{payout.payee?.display_name ?? "ไม่ระบุ"}</span>
                  <span className="block truncate text-sm text-muted">{[payout.description, shortDay(payout.paid_at.slice(0, 10), today)].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">{formatBaht(payout.amount)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
