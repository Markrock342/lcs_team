"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { Activity, Bell, Bot, ChevronRight, Palette, Shield, User, Wallet, type LucideIcon } from "lucide-react";
import { PageHeader, PageShell } from "@/components/mobile-ui";
import { ListSkeleton } from "@/components/Skeleton";
import { ErrorState } from "@/components/ui";
import { SystemHealthPanel } from "@/components/workspace/SystemHealthPanel";
import { useWide } from "@/hooks/useWide";
import { useData } from "@/lib/data/use-data";
import { hasPermission, isAdmin } from "@/lib/permissions";
import type { Profile } from "@/lib/types";
import { AssistantSection } from "./AssistantSection";
import { DeviceSection } from "./DeviceSection";
import { NotifySection } from "./NotifySection";
import { BankSection, ProfileSection } from "./ProfileSection";
import { TeamSection } from "./TeamSection";

type Section = { key: string; label: string; note: string; icon: LucideIcon; show?: (me: Profile) => boolean };
const SECTIONS: Section[] = [
  { key: "profile", label: "โปรไฟล์ของฉัน", note: "รูปและป้ายหน้าที่", icon: User },
  { key: "notify", label: "การแจ้งเตือน", note: "Push และเรื่องที่อยากให้แจ้ง", icon: Bell },
  { key: "bank", label: "บัญชีรับเงิน", note: "บัญชีที่ให้ทีมโอนเข้า", icon: Wallet },
  { key: "device", label: "ธีมและแอป", note: "สว่างหรือมืด ติดตั้งแอป", icon: Palette },
  { key: "assistant", label: "ผู้ช่วย AI", note: "Assistant และ ChatGPT", icon: Bot },
  { key: "team", label: "ทีมและสิทธิ์", note: "สิทธิ์ใช้งานและป้ายของทุกคน", icon: Shield, show: (me) => hasPermission(me.role, "manage_team") },
  { key: "health", label: "สุขภาพระบบ", note: "การเชื่อมต่อและค่าที่ต้องตั้ง", icon: Activity, show: (me) => isAdmin(me.role) },
];

/** จอคอมเห็นหมวดกับค่าตั้งข้างกัน มือถือเข้าทีละหมวด */
export function SettingsView() {
  const params = useSearchParams();
  const router = useRouter();
  const wide = useWide("(min-width: 64rem)");
  const { data, error, loading, reload, patch } = useData<{ profile: Profile }>("/api/neon/profiles?me=1");
  const me = data?.profile;
  const sections = SECTIONS.filter((item) => !item.show || (me && item.show(me)));
  const asked = sections.find((item) => item.key === params.get("section"));
  const current = asked ?? sections[0];

  // ลิงก์เดิม /settings#team
  useEffect(() => { if (window.location.hash === "#team") router.replace("/settings?section=team"); }, [router]);

  function content() {
    if (loading) return <ListSkeleton rows={4} label="กำลังโหลดการตั้งค่า" />;
    if (!me) return <ErrorState title="โหลดการตั้งค่าไม่สำเร็จ" description={error?.message} onRetry={() => void reload()} />;
    const change = (profile: Profile) => void patch(() => ({ profile }));
    if (current.key === "notify") return <NotifySection profile={me} onChange={change} />;
    if (current.key === "bank") return <BankSection profile={me} onChange={change} />;
    if (current.key === "device") return <DeviceSection canExport={hasPermission(me.role, "export_data")} />;
    if (current.key === "assistant") return <AssistantSection admin={isAdmin(me.role)} />;
    if (current.key === "team") return <TeamSection me={me} onMe={change} />;
    if (current.key === "health") return <SystemHealthPanel />;
    return <ProfileSection profile={me} onChange={change} />;
  }

  return (
    <PageShell>
      <PageHeader title={asked && !wide ? asked.label : "ตั้งค่า"} back={asked && !wide ? "/settings" : undefined} />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[17rem_minmax(0,48rem)] 2xl:grid-cols-[20rem_minmax(0,60rem)]">
        <nav aria-label="หมวดการตั้งค่า" className={`ticket-card overflow-clip max-lg:-mx-4 max-lg:-mt-4 max-lg:rounded-none! max-lg:border-x-0! max-lg:border-t-0! lg:sticky lg:top-20 lg:p-1.5 ${asked ? "max-lg:hidden" : ""}`}>
          <ul className="max-lg:divide-y max-lg:divide-border lg:space-y-0.5">
            {sections.map(({ key, label, note, icon: Icon }) => {
              const on = wide && key === current.key;
              return (
                <li key={key}>
                  <Link href={`/settings?section=${key}`} replace={wide} aria-current={on ? "page" : undefined} className={`flex min-h-16 items-center gap-3 px-4 py-2 lg:min-h-12 lg:rounded-lg lg:px-3 ${on ? "bg-accent-soft" : "hover:bg-card-hover"}`}>
                    <Icon size={19} aria-hidden className={`shrink-0 ${on ? "text-accent" : "text-muted"}`} />
                    <span className="min-w-0 flex-1"><span className="block truncate font-medium">{label}</span><span className="block truncate text-sm text-muted lg:text-xs">{note}</span></span>
                    <ChevronRight size={18} aria-hidden className="shrink-0 text-muted lg:hidden" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className={`min-w-0 space-y-4 lg:space-y-6 ${asked ? "max-lg:-mt-4" : ""} ${asked || (!loading && !me) ? "" : "max-lg:hidden"}`}>{content()}</div>
      </div>
    </PageShell>
  );
}
