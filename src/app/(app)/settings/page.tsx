"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bot, Check, Copy, Moon, Sun, Bell, Download, Smartphone, Shield, User, Camera, Wallet, PenLine, Plug } from "lucide-react";
import { PageHeader, PageShell } from "@/components/mobile-ui";
import { Button, Input, Select, Avatar, ProfileRoleBadges, PageLoader, ErrorState } from "@/components/ui";
import { WorkspaceBotSettings } from "@/components/WorkspaceBotSettings";
import { TeamTagEditor } from "@/components/TeamTagEditor";
import { SystemHealthPanel } from "@/components/workspace/SystemHealthPanel";
import { useTheme } from "@/components/ThemeProvider";
import { subscribeToPush, unsubscribeFromPush, sendTestPush, getPushBlockers, hasPushSubscription } from "@/components/PWARegister";
import { createClient } from "@/lib/supabase/client";
import { neonRequest } from "@/lib/neon/client";
import { uploadFile, isImageFile } from "@/lib/upload";
import { exportToCSV } from "@/lib/activity";
import { ROLE_ASSIGN_LABELS, ROLE_LABELS } from "@/lib/constants";
import {
  ASSIGNABLE_ROLES,
  ROLE_DESCRIPTIONS,
  hasPermission,
  isAdmin,
} from "@/lib/permissions";
import { getProfileDisplayRoles } from "@/lib/profile-display";
import { DEFAULT_TEAM_BANKS } from "@/lib/team-banks";
import type { NotificationPrefs } from "@/lib/notifications";
import type { Client, Profile, Task, TeamRole } from "@/lib/types";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<unknown>;
}

export default function SettingsPage() {
  const { theme, toggle } = useTheme();
  const [pushOn, setPushOn] = useState(false);
  const [pushLoading, setPushLoading] = useState(false);
  const [pushError, setPushError] = useState("");
  const [pushTesting, setPushTesting] = useState(false);
  const [pushBlockers, setPushBlockers] = useState<string[]>([]);
  const [installable, setInstallable] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileError, setProfileError] = useState("");
  const [team, setTeam] = useState<Profile[]>([]);
  const [roleSaving, setRoleSaving] = useState<string | null>(null);
  const [displaySaving, setDisplaySaving] = useState<string | null>(null);
  const [roleError, setRoleError] = useState("");
  const [avatarUploading, setAvatarUploading] = useState(false);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const [notifyPrefs, setNotifyPrefs] = useState<NotificationPrefs>({
    notify_chat: true,
    notify_mentions: true,
    notify_tasks: true,
  });
  const [notifySaving, setNotifySaving] = useState(false);
  const [bankForm, setBankForm] = useState({
    bank_name: "",
    bank_account_number: "",
    bank_account_name: "",
  });
  const [bankSaving, setBankSaving] = useState(false);
  const [bankSaved, setBankSaved] = useState(false);
  const [mcpEndpoint, setMcpEndpoint] = useState("/api/mcp");
  const [mcpCopied, setMcpCopied] = useState(false);
  const installPromptRef = useRef<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    async function initializeClientState() {
      await Promise.resolve();
      setPushBlockers(getPushBlockers());
      setIsStandalone(
        window.matchMedia("(display-mode: standalone)").matches ||
          (navigator as Navigator & { standalone?: boolean }).standalone === true
      );
      setIsIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
      setMcpEndpoint(`${window.location.origin}/api/mcp`);
    }

    function handleBeforeInstallPrompt(event: Event) {
      const promptEvent = event as BeforeInstallPromptEvent;
      promptEvent.preventDefault();
      installPromptRef.current = promptEvent;
      setInstallable(true);
    }

    void loadProfile();
    void initializeClientState();
    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  async function loadProfile() {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setProfileError("ไม่พบข้อมูลผู้ใช้ เข้าสู่ระบบอีกครั้ง");
      setProfileLoading(false);
      return;
    }

    let data: Profile;
    try {
      const response = await neonRequest<{ profile: Profile }>(
        "/api/neon/profiles?me=1",
        { cache: "no-store" },
      );
      data = response.profile;
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : "โหลดโปรไฟล์ไม่สำเร็จ");
      setProfileLoading(false);
      return;
    }
    setProfile(data);
    void hasPushSubscription().then((subscribed) => setPushOn(subscribed && data.push_enabled !== false));
    if (data) {
      setNotifyPrefs({
        notify_chat: data.notify_chat !== false,
        notify_mentions: data.notify_mentions !== false,
        notify_tasks: data.notify_tasks !== false,
      });
      setBankForm({
        bank_name:
          data.bank_name ??
          DEFAULT_TEAM_BANKS[data.username.toLowerCase().replace(/_.*$/, "")]
            ?.bank_name ??
          "",
        bank_account_number:
          data.bank_account_number ??
          DEFAULT_TEAM_BANKS[data.username.toLowerCase().replace(/_.*$/, "")]
            ?.bank_account_number ??
          "",
        bank_account_name:
          data.bank_account_name ??
          DEFAULT_TEAM_BANKS[data.username.toLowerCase().replace(/_.*$/, "")]
            ?.bank_account_name ??
          "",
      });
    }

    if (data && hasPermission(data.role, "manage_team")) {
      const { profiles } = await neonRequest<{ profiles: Profile[] }>(
        "/api/neon/profiles",
        { cache: "no-store" },
      );
      setTeam(profiles);
    }
    setProfileLoading(false);
  }

  async function updateMemberRole(memberId: string, role: TeamRole) {
    setRoleSaving(memberId);
    setRoleError("");
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user?.id === memberId) {
      setRoleError("เปลี่ยน role ตัวเองไม่ได้ — ให้ admin คนอื่นจัดการ (admin มีสิทธิ์ PM ครบอยู่แล้ว)");
      setRoleSaving(null);
      return;
    }

    try {
      await neonRequest("/api/neon/profiles", {
        method: "PATCH",
        body: JSON.stringify({ id: memberId, data: { role } }),
      });
      setTeam((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, role } : m))
      );
    } catch (error) {
      setRoleError(error instanceof Error ? error.message : "เปลี่ยนสิทธิ์ไม่สำเร็จ");
    }
    setRoleSaving(null);
  }

  async function updateMemberDisplayRole(memberId: string, role: TeamRole) {
    const member = team.find((m) => m.id === memberId);
    if (!member || !profile || !isAdmin(profile.role)) return;

    setDisplaySaving(memberId);
    setRoleError("");

    const current = getProfileDisplayRoles(member);
    let next = current.includes(role)
      ? current.filter((r) => r !== role)
      : [...current, role];
    if (next.length === 0) next = [member.role];

    try {
      await neonRequest("/api/neon/profiles", {
        method: "PATCH",
        body: JSON.stringify({ id: memberId, data: { display_roles: next } }),
      });
      setTeam((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, display_roles: next } : m))
      );
      if (memberId === profile.id) {
        setProfile({ ...profile, display_roles: next });
      }
    } catch (error) {
      setRoleError(error instanceof Error ? error.message : "แก้ป้ายหน้าที่ไม่สำเร็จ");
    }
    setDisplaySaving(null);
  }

  async function updateMemberCustomTags(memberId: string, tags: string[]) {
    const { profile: updated } = await neonRequest<{ profile: Profile }>("/api/neon/profiles", {
      method: "PATCH", body: JSON.stringify({ id: memberId, data: { custom_tags: tags } }),
    });
    setTeam((prev) => prev.map((member) => member.id === memberId ? updated : member));
    if (memberId === profile?.id) setProfile(updated);
  }

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !profile) return;

    if (!isImageFile(file.type)) {
      setRoleError("อัปโหลดได้เฉพาะไฟล์รูป");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setRoleError("รูปต้องไม่เกิน 5 MB");
      return;
    }

    setAvatarUploading(true);
    setRoleError("");

    const uploaded = await uploadFile(file, "avatars");
    if (!uploaded.ok) {
      setRoleError(uploaded.error);
      setAvatarUploading(false);
      e.target.value = "";
      return;
    }

    try {
      const { profile: updated } = await neonRequest<{ profile: Profile }>(
        "/api/neon/profiles",
        { method: "PATCH", body: JSON.stringify({ data: { avatar_url: uploaded.url } }) },
      );
      setProfile(updated);
    } catch (error) {
      setRoleError(error instanceof Error ? error.message : "บันทึกรูปโปรไฟล์ไม่สำเร็จ");
    }

    setAvatarUploading(false);
    e.target.value = "";
  }

  async function saveNotifyPref(key: keyof NotificationPrefs, value: boolean) {
    if (!profile) return;
    setNotifySaving(true);
    const next = { ...notifyPrefs, [key]: value };
    setNotifyPrefs(next);

    try {
      await neonRequest("/api/neon/profiles", {
        method: "PATCH",
        body: JSON.stringify({ data: { [key]: value } }),
      });
    } catch {
      setNotifyPrefs(notifyPrefs);
    }
    setNotifySaving(false);
  }

  async function togglePush() {
    if (pushLoading) return;
    setPushLoading(true); setPushError("");
    try {
      if (pushOn) {
        const ok = await unsubscribeFromPush();
        if (ok) setPushOn(false);
        else setPushError("ปิด Push ไม่สำเร็จ กรุณาลองอีกครั้ง");
      } else {
        const result = await subscribeToPush();
        if (result.ok) setPushOn(true);
        else setPushError(result.error);
      }
    } catch { setPushError("เชื่อมต่อบริการ Push ไม่สำเร็จ กรุณาลองอีกครั้ง"); }
    finally { setPushLoading(false); setPushBlockers(getPushBlockers()); }
  }

  async function testPush() {
    if (pushTesting) return;
    setPushTesting(true); setPushError("");
    try {
      const result = await sendTestPush();
      if (!result.ok) setPushError(result.error ?? "ทดสอบไม่สำเร็จ");
    } catch { setPushError("ทดสอบ Push ไม่สำเร็จ กรุณาตรวจการเชื่อมต่อแล้วลองอีกครั้ง"); }
    finally { setPushTesting(false); }
  }

  async function exportAll() {
    const [{ clients }, { tasks }] = await Promise.all([
      neonRequest<{ clients: Client[] }>("/api/neon/clients", { cache: "no-store" }),
      neonRequest<{ tasks: Task[] }>("/api/neon/tasks", { cache: "no-store" }),
    ]);
    exportToCSV(
      "clients.csv",
      ["ชื่อ", "บริษัท", "สถานะ", "ประเภท"],
      clients.map((c) => [c.name, c.company ?? "", c.status, c.project_type])
    );
    setTimeout(() => {
      exportToCSV(
        "tasks.csv",
        ["งาน", "ลูกค้า", "สถานะ", "เริ่ม", "ครบ"],
        tasks.map((t) => [
          t.title,
          t.client?.name ?? "",
          t.status,
          t.start_date ?? "",
          t.due_date ?? "",
        ])
      );
    }, 500);
  }

  async function saveBankInfo(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setBankSaving(true);
    setBankSaved(false);
    try {
      await neonRequest("/api/neon/profiles", {
        method: "PATCH",
        body: JSON.stringify({ data: {
          bank_name: bankForm.bank_name.trim() || null,
          bank_account_number: bankForm.bank_account_number.trim() || null,
          bank_account_name: bankForm.bank_account_name.trim() || null,
        } }),
      });
      setBankSaved(true);
      setProfile({ ...profile, ...bankForm });
    } catch (error) {
      setRoleError(error instanceof Error ? error.message : "บันทึกบัญชีไม่สำเร็จ");
    }
    setBankSaving(false);
  }

  async function installApp() {
    const prompt = installPromptRef.current;
    if (prompt) {
      await prompt.prompt();
      await prompt.userChoice;
      setInstallable(false);
    }
  }

  async function copyMcpEndpoint() {
    await navigator.clipboard.writeText(mcpEndpoint);
    setMcpCopied(true);
    window.setTimeout(() => setMcpCopied(false), 1800);
  }

  return (
    <PageShell width="compact">
      <PageHeader title="ตั้งค่า" description="จัดการโปรไฟล์ การแจ้งเตือน แอป และสุขภาพระบบ" />

      {profile && isAdmin(profile.role) && <SystemHealthPanel />}

      <section className="ticket-card overflow-hidden">
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <Bot size={20} className="text-accent" />
          <div className="min-w-0">
            <h2 className="font-semibold">LCS Assistant และ ChatGPT</h2>
            <p className="text-sm text-muted">ถามงาน อ่านโค้ด และเปิดข้อมูลทีมจากมือถือหรือ ChatGPT</p>
          </div>
        </div>
        <div className="space-y-4 p-5">
          <div className="flex flex-col gap-3 rounded-xl bg-surface-soft p-4 sm:flex-row sm:items-center">
            <Plug size={18} className="shrink-0 text-accent" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">ChatGPT MCP endpoint</p>
              <code className="mt-1 block overflow-x-auto whitespace-nowrap text-xs text-muted">{mcpEndpoint}</code>
            </div>
            <Button variant="secondary" onClick={() => void copyMcpEndpoint()} className="shrink-0">
              {mcpCopied ? <Check size={16} /> : <Copy size={16} />}
              {mcpCopied ? "คัดลอกแล้ว" : "คัดลอก"}
            </Button>
          </div>
          <p className="text-sm leading-relaxed text-muted">
            Connector อ่านข้อมูลงานและโค้ดได้ตามสิทธิ์ของบัญชี ส่วน Admin และ PM สร้างงานใหม่ได้เมื่อยืนยันงานนั้นอย่างชัดเจน ระบบไม่อนุญาตให้ ChatGPT แก้หรือลบงาน ส่งข้อความ แก้โค้ด merge หรือ deploy และไม่ต้องส่ง token, password หรือ GitHub key ให้ ChatGPT
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href="/assistant"><Button>เปิด LCS Assistant</Button></Link>
            <Link href="/code"><Button variant="secondary">เปิด Code Workspace</Button></Link>
          </div>
          <p className="text-xs leading-relaxed text-muted">
            ก่อนเชื่อมครั้งแรก ผู้ดูแลต้องเปิด OAuth Server, Dynamic Client Registration และตั้ง Consent path เป็น <code>/oauth/consent</code> ใน Supabase ตาม README
          </p>
        </div>
      </section>

      <section className="ticket-card overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-border">
          <PenLine size={20} className="text-accent" />
          <div>
            <h2 className="font-semibold">ผู้ช่วยร่างข้อความ</h2>
            <p className="text-sm text-muted">ร่างข้อความขาย ไม่ส่งแทน และไม่เปลี่ยนสถานะเอง</p>
          </div>
        </div>
        <div className="space-y-3 p-5">
          <p className="text-sm text-muted">
            ไปที่แผนกขาย แล้วเปิดการ์ดรายชื่อเป้าหมาย จะมีปุ่มร่างอีเมล สคริปต์โทร สรุปการคุย และงานถัดไป
          </p>
          <p className="text-sm text-muted">
            ต้องใส่ <span className="font-medium text-foreground">GEMINI_API_KEY</span> ใน environment ของเซิร์ฟเวอร์ (คีย์ Google AI Studio ที่ขึ้นต้น AIza) อย่าใส่ใน NEXT_PUBLIC_
          </p>
          <Link href="/sales?view=prospects">
            <Button>ไปแผนกขาย</Button>
          </Link>
        </div>
      </section>

      {profileLoading && <PageLoader label="กำลังโหลดการตั้งค่า..." />}
      {!profileLoading && profileError && (
        <ErrorState
          title="โหลดโปรไฟล์ไม่สำเร็จ"
          description={profileError}
          onRetry={() => {
            setProfileError("");
            setProfileLoading(true);
            void loadProfile();
          }}
        />
      )}

      {!profileLoading && profile && (
        <section className="ticket-card overflow-hidden">
          <div className="flex items-center gap-3 px-5 py-4 border-b border-border">
            <User size={20} className="text-accent" />
            <div>
              <h2 className="font-semibold">โปรไฟล์ของฉัน</h2>
              <p className="text-sm text-muted">รูปและป้ายหน้าที่ที่ทีมเห็น</p>
            </div>
          </div>
          <div className="p-5 space-y-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={avatarUploading}
                className="relative shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-accent/40 min-h-12 min-w-12"
                aria-label="เปลี่ยนรูปโปรไฟล์"
              >
                <Avatar
                  name={profile.display_name}
                  src={profile.avatar_url}
                  size="lg"
                />
                <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 opacity-0 hover:opacity-100 transition-opacity">
                  {avatarUploading ? (
                    <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Camera size={18} className="text-white" />
                  )}
                </span>
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarChange}
              />
              <div>
                <p className="font-medium text-sm">{profile.display_name}</p>
                <p className="text-xs text-muted">@{profile.username}</p>
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={avatarUploading}
                  className="mt-1 min-h-11 text-sm font-medium text-accent hover:underline disabled:opacity-50"
                >
                  {avatarUploading ? "กำลังอัปโหลด..." : "เปลี่ยนรูปโปรไฟล์"}
                </button>
                <div className="mt-1">
                  <ProfileRoleBadges profile={profile} size="xs" />
                </div>
              </div>
            </div>
            <p className="text-sm text-muted">
              สิทธิ์จริง: <strong>{ROLE_ASSIGN_LABELS[profile.role]}</strong>
              {!isAdmin(profile.role) && " — badge ถูกกำหนดโดย admin"}
            </p>
            {!isAdmin(profile.role) &&
              getProfileDisplayRoles(profile).includes("admin") && (
                <p className="rounded-xl bg-(--status-amber-bg) p-4 text-sm text-(--status-amber-fg)" role="status">
                  มีป้าย Admin แต่สิทธิ์จริงยังเป็น PM จึงยังจัดการทีมไม่ได้{" "}
                  <strong>จัดการทีม & สิทธิ์</strong> จนกว่าจะตั้ง role เป็น admin ใน
                  Supabase (รัน <code className="text-accent">fix-restore-admin.sql</code>)
                </p>
              )}
          </div>
        </section>
      )}

      {roleError && (
        <div className="rounded-xl bg-(--status-red-bg) p-4 text-sm text-(--status-red-fg)" role="alert">
          {roleError}
        </div>
      )}

      {!profileLoading && profile && (
        <section className="ticket-card overflow-hidden">
          <div className="flex items-center gap-3 px-5 py-4 border-b border-border">
            <Wallet size={20} className="text-accent" />
            <div>
              <h2 className="font-semibold">บัญชีรับเงิน</h2>
              <p className="text-sm text-muted">
                แสดงให้ทีมเห็นเมื่อโอนเงินในหน้าจ่ายทีม
              </p>
            </div>
          </div>
          <form onSubmit={saveBankInfo} className="p-5 space-y-4">
            <Input
              label="ธนาคาร"
              placeholder="เช่น กรุงไทย"
              value={bankForm.bank_name}
              onChange={(e) =>
                setBankForm({ ...bankForm, bank_name: e.target.value })
              }
            />
            <Input
              label="เลขบัญชี"
              placeholder="xxx-x-xxxxx-x"
              className="font-mono"
              value={bankForm.bank_account_number}
              onChange={(e) =>
                setBankForm({ ...bankForm, bank_account_number: e.target.value })
              }
            />
            <Input
              label="ชื่อบัญชี"
              placeholder="ชื่อที่โอนเข้า"
              value={bankForm.bank_account_name}
              onChange={(e) =>
                setBankForm({ ...bankForm, bank_account_name: e.target.value })
              }
            />
            <Button type="submit" loading={bankSaving} className="w-full">
              บันทึกบัญชี
            </Button>
            {bankSaved && (
              <p className="rounded-xl bg-(--status-green-bg) p-3 text-center text-sm font-medium text-(--status-green-fg)" role="status">บันทึกบัญชีแล้ว</p>
            )}
          </form>
        </section>
      )}

      {profile && hasPermission(profile.role, "manage_team") && (
        <section id="team" className="ticket-card overflow-hidden">
          <div className="flex items-center gap-3 px-5 py-4 border-b border-border">
            <Shield size={20} className="text-accent" />
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold">จัดการทีมและสิทธิ์</h2>
              <p className="text-sm text-muted">กำหนดสิทธิ์ใช้งาน ป้ายหน้าที่ และป้ายทีมที่ตั้งชื่อเองได้</p>
            </div>
            <Link href="/team" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent">
              ดูหน้าสมาชิก
            </Link>
          </div>
          <div className="divide-y divide-border">
            {team.map((member) => (
              <div key={member.id} className="p-5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">{member.display_name}</p>
                    <p className="text-xs text-muted">@{member.username}</p>
                  </div>
                  <ProfileRoleBadges profile={member} size="xs" />
                </div>
                <Select
                  label="หน้าที่ (สิทธิ์จริง)"
                  value={member.role}
                  disabled={roleSaving === member.id || member.id === profile?.id}
                  onChange={(e) =>
                    updateMemberRole(member.id, e.target.value as TeamRole)
                  }
                >
                  {ASSIGNABLE_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {ROLE_ASSIGN_LABELS[role]}
                    </option>
                  ))}
                </Select>
                <div>
                  <p className="text-sm text-muted mb-2">ป้ายหน้าที่มาตรฐาน</p>
                  <div className="flex flex-wrap gap-2">
                    {ASSIGNABLE_ROLES.map((role) => {
                      const on = getProfileDisplayRoles(member).includes(role);
                      return (
                        <button
                          key={role}
                          type="button"
                          disabled={displaySaving === member.id}
                          onClick={() => updateMemberDisplayRole(member.id, role)}
                          className={`min-h-11 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                            on
                              ? "bg-accent-soft text-accent"
                              : "bg-surface-soft border border-border text-muted hover:text-foreground"
                          }`}
                        >
                          {ROLE_LABELS[role]}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-sm text-muted">
                    ป้ายบัญชี หรือแอดมิน ถึงจะเข้าหน้าการเงินได้ — FN คือ Front End ไม่ใช่บัญชี
                  </p>
                </div>
                <TeamTagEditor tags={member.custom_tags ?? []}
                  suggestions={[...new Set(team.flatMap((person) => person.custom_tags ?? []))]}
                  onSave={(tags) => updateMemberCustomTags(member.id, tags)} />
                <p className="text-sm text-muted">{ROLE_DESCRIPTIONS[member.role]}</p>
                {member.id === profile?.id && (
                  <p className="text-sm text-(--status-amber-fg)">
                    เปลี่ยนสิทธิ์ตัวเองไม่ได้ ต้องให้แอดมินคนอื่นทำแทน
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {profile && isAdmin(profile.role) && <WorkspaceBotSettings />}

      <section className="ticket-card divide-y divide-border overflow-hidden">
        <div className="flex min-h-20 items-center justify-between gap-4 p-5">
          <div className="flex items-center gap-3">
            {theme === "dark" ? <Moon size={20} className="text-accent" /> : <Sun size={20} className="text-(--status-amber-fg)" />}
            <div>
              <p className="font-medium">ธีม</p>
              <p className="text-sm text-muted">{theme === "dark" ? "โหมดมืด" : "โหมดสว่าง"}</p>
            </div>
          </div>
          <Button variant="secondary" onClick={toggle}>สลับ</Button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Bell size={20} className="text-accent" />
              <div>
                <p className="font-medium">การแจ้งเตือนแบบ Push</p>
                <p className="text-sm text-muted">
                  {pushOn ? "เปิดอยู่" : "ปิดอยู่"} · แจ้งได้แม้ปิดแอป
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {pushOn && (
                <Button
                  variant="secondary"
                  loading={pushTesting}
                  onClick={testPush}
                  className="px-3"
                >
                  ทดสอบ
                </Button>
              )}
              <Button variant={pushOn ? "secondary" : "primary"} loading={pushLoading} onClick={togglePush}>
                {pushOn ? "ปิด" : "เปิด"}
              </Button>
            </div>
          </div>
          {pushBlockers.length > 0 && (
            <ul className="rounded-xl bg-(--status-amber-bg) p-4 pl-8 text-sm text-(--status-amber-fg) space-y-1 list-disc">
              {pushBlockers.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}
          {pushError && (
            <p className="rounded-xl bg-(--status-red-bg) p-4 text-sm text-(--status-red-fg)" role="alert">
              {pushError}
              <span className="mt-2 block text-muted">การแจ้งเตือนในเว็บยังใช้งานได้ตามการตั้งค่าด้านล่าง</span>
            </p>
          )}
        </div>

        <div className="p-5 space-y-4">
          <div>
            <p className="font-medium">การแจ้งเตือนในแอป</p>
            <p className="text-sm text-muted mt-0.5">
              แสดงแถบแจ้งเตือนและจำนวนที่ยังไม่อ่านขณะเปิดเว็บ เลือกเรื่องที่ต้องการรับได้ด้านล่าง
            </p>
          </div>
          {(
            [
              {
                key: "notify_chat" as const,
                label: "ข้อความแชท",
                desc: "แจ้งเมื่อมีข้อความใหม่ในช่อง",
              },
              {
                key: "notify_mentions" as const,
                label: "การกล่าวถึง",
                desc: "แจ้งเมื่อมีคนกล่าวถึงคุณ",
              },
              {
                key: "notify_tasks" as const,
                label: "งานที่มอบหมาย",
                desc: "งานใหม่และกำหนดส่งที่ใกล้เข้ามา",
              },
            ] as const
          ).map(({ key, label, desc }) => (
            <div key={key} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium">{label}</p>
                <p className="text-sm text-muted">{desc}</p>
              </div>
              <button
                type="button"
                disabled={notifySaving}
                onClick={() => saveNotifyPref(key, !notifyPrefs[key])}
                className="relative h-11 w-12 shrink-0"
                aria-pressed={notifyPrefs[key]}
                aria-label={`${label}: ${notifyPrefs[key] ? "เปิด" : "ปิด"}`}
              >
                <span
                  className={`absolute inset-x-0 top-2 h-7 rounded-full transition-colors ${
                    notifyPrefs[key] ? "bg-accent" : "bg-surface-raised"
                  }`}
                >
                  <span
                    className={`absolute left-0.5 top-0.5 h-6 w-6 rounded-full bg-foreground transition-transform ${
                      notifyPrefs[key] ? "translate-x-5" : ""
                    }`}
                  />
                </span>
              </button>
            </div>
          ))}
        </div>

        {!isStandalone && (
          <div className="p-5 space-y-3">
            <div className="flex items-center gap-3">
              <Smartphone size={20} className="text-accent shrink-0" />
              <div className="min-w-0">
                <p className="font-medium">ติดตั้งแอป</p>
                <p className="text-sm text-muted">เพิ่มไว้บนหน้าจอโฮม</p>
              </div>
              {installable && (
                <Button onClick={installApp} className="shrink-0 ml-auto">
                  ติดตั้ง
                </Button>
              )}
            </div>
            {!installable && isIos && (
              <p className="text-sm text-muted pl-8">
                iPhone/iPad: เปิดด้วย Safari กดปุ่ม <strong>แชร์</strong> แล้วเลือก <strong>Add to Home Screen</strong>
              </p>
            )}
            {!installable && !isIos && (
              <p className="text-sm text-muted pl-8">
                Chrome/Edge: กดเมนูจุดสามจุด แล้วเลือก <strong>Install app</strong> หรือ <strong>ติดตั้งแอป</strong>
              </p>
            )}
          </div>
        )}

        {isStandalone && (
          <div className="flex items-center gap-3 p-5 text-(--status-green-fg)">
            <Smartphone size={20} />
            <p className="font-medium">ติดตั้งเป็นแอปแล้ว</p>
          </div>
        )}

        <div className="flex min-h-20 items-center justify-between gap-4 p-5">
          <div className="flex items-center gap-3">
            <Download size={20} className="text-accent" />
            <div>
              <p className="font-medium">ส่งออกข้อมูล</p>
              <p className="text-sm text-muted">ดาวน์โหลดลูกค้าและงานเป็น CSV</p>
            </div>
          </div>
          {(!profile || hasPermission(profile.role, "export_data")) && (
            <Button variant="secondary" onClick={exportAll}>ส่งออก</Button>
          )}
        </div>
      </section>

      {!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && (
        <div className="rounded-2xl bg-(--status-amber-bg) p-4 text-sm text-(--status-amber-fg) space-y-1" role="status">
          <p><strong>ยังไม่ได้ตั้งค่า Push</strong> แอปยังใช้งานได้ตามปกติ</p>
          <p>
            ถ้าอยากได้ push: รัน <code>node scripts/generate-vapid.js</code> แล้วใส่ 3 ค่าใน{" "}
            <code>.env.local</code> (local) และ <strong>Vercel Environment Variables</strong> (production) แล้ว redeploy
          </p>
        </div>
      )}
    </PageShell>
  );
}
