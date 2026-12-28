"use client";

import { ArrowRight, Copy, Send, Users } from "lucide-react";
import { SplitView } from "@/components/SplitView";
import { Avatar, Button, Card, CardHeader, EmptyState } from "@/components/ui";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import type { TeamPayout } from "@/lib/extras-types";
import { formatBaht } from "@/lib/money";
import { hasBankInfo } from "@/lib/team-banks";
import { shortDay } from "@/lib/thai-date";
import type { Profile } from "@/lib/types";

const BLEED = "max-lg:-mx-4 max-lg:rounded-none! max-lg:border-x-0!";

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
  const list = (
    <Card className={`overflow-clip max-lg:-mt-4 max-lg:border-t-0! ${BLEED}`}>
      <ul className="divide-y divide-border" aria-label="บัญชีรับโอนของทีม">
        {sorted.map((member) => (
          <li key={member.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 lg:grid lg:min-h-15 lg:grid-cols-[minmax(0,1fr)_11rem_auto] lg:py-2">
            <span className="flex min-w-0 flex-1 basis-52 items-center gap-3">
              <Avatar name={member.display_name} src={member.avatar_url} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{member.display_name}</span>
                {hasBankInfo(member)
                  ? <span className="block truncate text-sm text-muted">{member.bank_name} · {member.bank_account_name}</span>
                  : <span className="block text-sm text-muted">ยังไม่ใส่บัญชีรับโอนในหน้าตั้งค่า</span>}
              </span>
            </span>
            {hasBankInfo(member) && (
              <>
                <span className="select-all font-semibold tabular-nums max-lg:pl-12">{member.bank_account_number}</span>
                <span className="ml-auto flex gap-1">
                  <Button variant="ghost" onClick={() => void copy(member)} aria-label={`คัดลอกเลขบัญชีของ ${member.display_name}`}><Copy size={16} aria-hidden /><span className="max-lg:sr-only">คัดลอก</span></Button>
                  <Button variant="secondary" onClick={() => onPay(member.id)} aria-label={`จ่ายเงินให้ ${member.display_name}`}><Send size={16} aria-hidden /> จ่ายเงิน</Button>
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
  if (!payouts.length) return list;
  return (
    <SplitView sideLabel="โอนล่าสุด" from="xl" width="md" side={(
      <Card className={`overflow-clip ${BLEED}`}>
        <CardHeader title="โอนล่าสุด" />
        <ul className="divide-y divide-border">
          {payouts.map((payout) => (
            <li key={payout.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 text-sm font-medium">{payout.payer?.display_name ?? "ไม่ระบุ"}<ArrowRight size={15} aria-label="โอนให้" className="text-muted" />{payout.payee?.display_name ?? "ไม่ระบุ"}</span>
                <span className="block truncate text-sm text-muted">{[payout.description, shortDay(payout.paid_at.slice(0, 10), today)].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums">{formatBaht(payout.amount)}</span>
            </li>
          ))}
        </ul>
      </Card>
    )}>{list}</SplitView>
  );
}
