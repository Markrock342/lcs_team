"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { FormError } from "@/components/form-ui";
import { TeamTagEditor } from "@/components/TeamTagEditor";
import { Avatar, ErrorState, ProfileRoleBadges, Select } from "@/components/ui";
import { ListSkeleton } from "@/components/Skeleton";
import { ROLE_ASSIGN_LABELS, ROLE_LABELS } from "@/lib/constants";
import { useData } from "@/lib/data/use-data";
import { neonRequest } from "@/lib/neon/client";
import { ASSIGNABLE_ROLES, ROLE_DESCRIPTIONS, isAdmin } from "@/lib/permissions";
import { getProfileDisplayRoles } from "@/lib/profile-display";
import type { Profile, TeamRole } from "@/lib/types";
import { Panel } from "./parts";

type Team = { profiles: Profile[] };

function Member({ member, me, tags, onSave }: { member: Profile; me: Profile; tags: string[]; onSave: (id: string, data: Partial<Profile>) => Promise<void> }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const shown = getProfileDisplayRoles(member);
  const own = member.id === me.id;

  async function save(data: Partial<Profile>, failed: string) {
    setSaving(true);
    setError("");
    try {
      await onSave(member.id, data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : failed);
    }
    setSaving(false);
  }

  function toggleBadge(role: TeamRole) {
    const next = shown.includes(role) ? shown.filter((item) => item !== role) : [...shown, role];
    void save({ display_roles: next.length ? next : [member.role] }, "แก้ป้ายหน้าที่ไม่สำเร็จ");
  }

  return (
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2 hover:bg-card-hover [&::-webkit-details-marker]:hidden">
        <Avatar name={member.display_name} src={member.avatar_url} />
        <span className="min-w-0 flex-1"><span className="block truncate font-medium">{member.display_name}</span><span className="block truncate text-sm text-muted">@{member.username} · {ROLE_ASSIGN_LABELS[member.role]}</span></span>
        <span className="max-sm:hidden"><ProfileRoleBadges profile={member} size="xs" /></span>
        <ChevronDown size={18} aria-hidden className="shrink-0 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="space-y-5 px-4 pb-5 pt-2 sm:pl-16">
        <FormError message={error} />
        <div className="max-w-md">
          <Select label="สิทธิ์ใช้งานจริง" value={member.role} disabled={saving || own} onChange={(event) => void save({ role: event.target.value as TeamRole }, "เปลี่ยนสิทธิ์ไม่สำเร็จ")}>
            {ASSIGNABLE_ROLES.map((role) => <option key={role} value={role}>{ROLE_ASSIGN_LABELS[role]}</option>)}
          </Select>
          <p className="mt-1.5 text-sm text-muted">{own ? "เปลี่ยนสิทธิ์ตัวเองไม่ได้ ให้แอดมินคนอื่นทำแทน" : ROLE_DESCRIPTIONS[member.role]}</p>
        </div>
        {isAdmin(me.role) && (
          <fieldset disabled={saving}>
            <legend className="mb-2 text-sm font-medium">ป้ายหน้าที่ที่ทีมเห็น</legend>
            <div className="flex flex-wrap gap-2">
              {ASSIGNABLE_ROLES.map((role) => <button key={role} type="button" aria-pressed={shown.includes(role)} onClick={() => toggleBadge(role)} className={`min-h-11 rounded-lg border px-3 text-sm font-medium lg:min-h-9 ${shown.includes(role) ? "border-accent bg-accent-soft text-accent" : "border-control bg-card text-muted hover:text-foreground"}`}>{ROLE_LABELS[role]}</button>)}
            </div>
            <p className="mt-2 text-sm text-muted">ป้ายไม่เปลี่ยนสิทธิ์ การเข้าหน้าการเงินดูจากสิทธิ์ใช้งานจริง · FN คือ Front End ไม่ใช่บัญชี</p>
          </fieldset>
        )}
        <TeamTagEditor tags={member.custom_tags ?? []} suggestions={tags} onSave={(next) => onSave(member.id, { custom_tags: next })} />
      </div>
    </details>
  );
}

export function TeamSection({ me, onMe }: { me: Profile; onMe: (profile: Profile) => void }) {
  const { data, error, loading, reload, patch } = useData<Team>("/api/neon/profiles");
  const team = data?.profiles ?? [];
  const tags = [...new Set(team.flatMap((person) => person.custom_tags ?? []))];

  async function save(id: string, change: Partial<Profile>) {
    const { profile } = await neonRequest<{ profile: Profile }>("/api/neon/profiles", { method: "PATCH", body: JSON.stringify({ id, data: change }) });
    void patch((current) => ({ ...current, profiles: current.profiles.map((person) => (person.id === id ? { ...person, ...profile } : person)) }));
    if (id === me.id) onMe({ ...me, ...profile });
  }

  return (
    <Panel title="ทีมและสิทธิ์" description="เลือกคนเพื่อแก้สิทธิ์ ป้ายหน้าที่ และป้ายทีม" className="divide-y divide-border" action={<Link href="/team" className="inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline">ดูสมาชิก</Link>}>
      {loading ? <div className="p-4"><ListSkeleton rows={5} label="กำลังโหลดสมาชิก" /></div>
        : error && !data ? <div className="p-4"><ErrorState title="โหลดสมาชิกไม่สำเร็จ" description={error.message} onRetry={() => void reload()} /></div>
          : team.map((member) => <Member key={member.id} member={member} me={me} tags={tags} onSave={save} />)}
    </Panel>
  );
}
