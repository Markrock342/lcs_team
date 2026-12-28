"use client";

import Link from "next/link";
import { useState } from "react";
import { MessageSquare, Shield, UsersRound } from "lucide-react";
import { FilterTabs, PageHeader, PageShell } from "@/components/mobile-ui";
import { useRole } from "@/components/RoleProvider";
import { ListSkeleton } from "@/components/Skeleton";
import { Avatar, Card, EmptyState, ErrorState, ProfileRoleBadges, buttonClass } from "@/components/ui";
import { chatDmHref } from "@/lib/channels";
import { ROLE_ASSIGN_LABELS, ROLE_LABELS } from "@/lib/constants";
import { useData } from "@/lib/data/use-data";
import { ASSIGNABLE_ROLES, isAdmin } from "@/lib/permissions";
import { formatPresenceStatus, isOnline } from "@/lib/presence";
import { getProfileDisplayRoles } from "@/lib/profile-display";
import type { Profile, Task } from "@/lib/types";

const COLUMNS = "lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.6fr)_9rem_8rem_11rem_8rem] lg:gap-4";

export default function TeamPage() {
  const { role, profile } = useRole();
  const people = useData<{ profiles: Profile[] }>("/api/neon/profiles");
  const work = useData<{ tasks: Task[] }>("/api/neon/tasks");
  const [filter, setFilter] = useState("all");
  const members = [...(people.data?.profiles ?? [])].sort((a, b) => Number(isOnline(b.last_seen_at)) - Number(isOnline(a.last_seen_at)) || a.display_name.localeCompare(b.display_name, "th"));
  const inFilter = (key: string) => members.filter((member) => key === "all" || (key === "online" ? isOnline(member.last_seen_at) : getProfileDisplayRoles(member).some((badge) => badge === key)));
  const visible = inFilter(filter);
  const openTasks = (id: string) => work.data?.tasks.filter((task) => task.assigned_to === id && task.status !== "done").length;
  const tabs = [{ key: "all", label: "ทั้งหมด" }, { key: "online", label: "ออนไลน์" }, ...ASSIGNABLE_ROLES.map((key) => ({ key, label: ROLE_LABELS[key] }))]
    .map((tab) => ({ ...tab, count: inFilter(tab.key).length }))
    .filter((tab) => tab.count || tab.key === filter || tab.key === "online");

  return (
    <PageShell>
      <PageHeader
        title="สมาชิกทีม"
        tabs={<FilterTabs tabs={tabs} active={filter} onChange={setFilter} />}
        more={role && isAdmin(role) ? [{ label: "จัดการสิทธิ์", icon: <Shield size={17} />, href: "/settings?section=team" }] : []}
      />
      {people.loading ? <Card className="p-4"><ListSkeleton rows={8} label="กำลังโหลดสมาชิกทีม" /></Card>
        : people.error && !people.data ? <ErrorState title="โหลดสมาชิกทีมไม่สำเร็จ" description={people.error.message} onRetry={() => void people.reload()} />
          : !visible.length ? <EmptyState icon={<UsersRound size={26} />} title="ไม่มีใครในตัวกรองนี้" description="ลองเลือกทั้งหมด หรือหน้าที่อื่น" />
            : (
              <Card className="overflow-clip max-lg:-mx-4 max-lg:-mt-4 max-lg:rounded-none! max-lg:border-x-0! max-lg:border-t-0!">
                <div aria-hidden className={`hidden border-b border-border bg-surface-soft px-4 py-1.5 text-sm text-muted ${COLUMNS}`}><span>ชื่อ</span><span>หน้าที่</span><span>สิทธิ์</span><span>งานค้าง</span><span>สถานะ</span><span /></div>
                <ul className="divide-y divide-border">
                  {visible.map((member) => {
                    const online = isOnline(member.last_seen_at);
                    const count = openTasks(member.id);
                    return (
                      <li key={member.id} className={`flex min-h-16 items-center gap-3 px-4 py-2 hover:bg-card-hover lg:min-h-14 ${COLUMNS}`}>
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span className="relative shrink-0"><Avatar name={member.display_name} src={member.avatar_url} /><span aria-hidden className={`absolute -bottom-0.5 -right-0.5 size-3 rounded-full border-2 border-card ${online ? "bg-(--status-green-fg)" : "bg-muted"}`} /></span>
                          <div className="min-w-0">
                            <h2 className="truncate font-medium">{member.display_name}</h2>
                            <p className="truncate text-sm text-muted"><span className="max-lg:hidden">@{member.username}</span><span className="lg:hidden">{ROLE_ASSIGN_LABELS[member.role]}{count === undefined ? "" : count ? ` · งานค้าง ${count}` : " · ไม่มีงานค้าง"} · {online ? "ออนไลน์" : formatPresenceStatus(member.last_seen_at).replace("ออฟไลน์ · ", "")}</span></p>
                          </div>
                        </div>
                        <div className="max-lg:hidden"><ProfileRoleBadges profile={member} size="xs" /></div>
                        <p className="truncate text-sm max-lg:hidden">{ROLE_ASSIGN_LABELS[member.role]}</p>
                        <p className="text-sm tabular-nums max-lg:hidden">{count === undefined ? "" : count ? <Link href={`/tasks?assignee=${member.id}`} className="inline-flex min-h-9 items-center font-medium text-accent hover:underline">{count} งาน</Link> : <span className="text-muted">ไม่มี</span>}</p>
                        <p className={`truncate text-sm max-lg:hidden ${online ? "font-medium text-(--status-green-fg)" : "text-muted"}`}>{online ? "ออนไลน์" : formatPresenceStatus(member.last_seen_at)}</p>
                        {profile && member.id !== profile.id
                          ? <Link href={chatDmHref(member.id)} aria-label={`ส่งข้อความถึง ${member.display_name}`} className={buttonClass("secondary", "shrink-0 lg:justify-self-end")}><MessageSquare size={16} aria-hidden /><span className="max-sm:sr-only">ข้อความ</span></Link>
                          : <span className="text-sm text-muted lg:justify-self-end">คุณ</span>}
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}
    </PageShell>
  );
}
