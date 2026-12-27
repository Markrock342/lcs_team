"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, Search } from "lucide-react";
import { Suspense, useState, useRef, useEffect } from "react";
import { InAppNotificationToasts } from "./InAppNotificationToasts";
import { CommandPalette } from "./CommandPalette";
import { ActionFeedbackProvider } from "./workspace/ActionFeedback";
import { createClient } from "@/lib/supabase/client";
import { signOutAndLeave } from "@/lib/sign-out";
import { clearData } from "@/lib/data/use-data";
import { Avatar, Drawer, ProfileRoleBadges } from "./ui";
import { Logo } from "./Logo";
import { NotificationProvider, useNotifications } from "./NotificationProvider";
import { ThemeToggle } from "./ThemeToggle";
import { NotificationBell } from "./NotificationBell";
import { getPageTitle } from "./mobile-ui";
import { usePresenceHeartbeat } from "@/hooks/usePresenceHeartbeat";
import { MAIN_NAV, EXTRA_NAV, DESKTOP_SECONDARY_NAV, MOBILE_NAV, isNavActive, filterNavByAccess } from "@/lib/nav";
import { RoleProvider } from "./RoleProvider";
import { canViewFinance } from "@/lib/permissions";
import type { Profile } from "@/lib/types";

function NavLinks({
  items,
  pathname,
  chatUnread = 0,
  onNavigate,
}: {
  items: typeof MAIN_NAV;
  pathname: string;
  chatUnread?: number;
  onNavigate?: () => void;
}) {
  return (
    <>
      {items.map(({ href, label, icon: Icon }) => {
        const active = isNavActive(pathname, href);
        const showUnread = href === "/chat" && chatUnread > 0;
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            className={`flex min-h-11 items-center gap-3 px-3 py-2.5 rounded-xl text-[0.9375rem] font-medium transition-colors ${
              active
                ? "bg-accent/10 text-accent"
                : "text-muted hover:text-foreground hover:bg-card-hover"
            }`}
            aria-current={active ? "page" : undefined}
          >
            <Icon size={20} />
            <span className="flex-1 truncate">{label}</span>
            {showUnread && (
              <span className="min-w-6 rounded-full bg-accent px-1.5 py-0.5 text-center text-xs font-semibold text-on-accent">
                {chatUnread > 99 ? "99+" : chatUnread}
              </span>
            )}
          </Link>
        );
      })}
    </>
  );
}

export function AppShell({
  profile,
  children,
}: {
  profile: Profile | null;
  children: React.ReactNode;
}) {
  const userId = profile?.id;

  // เปลี่ยนผู้ใช้หรือออกจากระบบ (รวมจากแท็บอื่น) แล้วต้องไม่เห็นข้อมูลเดิม
  useEffect(() => {
    if (!userId) return;
    const { data } = createClient().auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || (session && session.user.id !== userId)) {
        void clearData();
        window.location.reload();
      }
    });
    return () => {
      data.subscription.unsubscribe();
      void clearData();
    };
  }, [userId]);

  return (
    <NotificationProvider key={userId ?? "signed-out"} userId={userId}>
      <RoleProvider profile={profile}>
        <ActionFeedbackProvider>
          <Shell profile={profile}>{children}</Shell>
        </ActionFeedbackProvider>
      </RoleProvider>
    </NotificationProvider>
  );
}

function Shell({
  profile,
  children,
}: {
  profile: Profile | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const isConversation = pathname === "/chat" || pathname.startsWith("/chat/") || pathname === "/assistant";

  const financeAccess = canViewFinance(profile);
  const access = { canViewFinance: financeAccess, isGuest: profile?.role === "guest" };
  const mainNav = filterNavByAccess(MAIN_NAV, access);
  const extraNav = filterNavByAccess(DESKTOP_SECONDARY_NAV, access);
  const allExtraNav = filterNavByAccess(EXTRA_NAV, access);
  const mobileNav = filterNavByAccess(MOBILE_NAV, access);
  const { chatUnread } = useNotifications();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  usePresenceHeartbeat();

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    if (!profileOpen) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setProfileOpen(false);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [profileOpen]);

  async function handleLogout() {
    await signOutAndLeave();
  }

  return (
    <div className="flex min-h-dvh">
      <a
        href="#main-content"
        className="fixed left-3 top-3 z-50 -translate-y-20 rounded-xl bg-accent px-4 py-2 font-semibold text-on-accent transition-transform focus-visible:translate-y-0"
      >
        ข้ามไปเนื้อหา
      </a>
      {profile && (
        <Suspense fallback={null}>
          <InAppNotificationToasts />
        </Suspense>
      )}
      <aside className="hidden lg:flex flex-col w-64 bg-sidebar border-r border-border fixed inset-y-0 left-0 overflow-y-auto">
        <div className="p-5 border-b border-border">
          <div className="flex items-center gap-3">
            <Logo size="sm" />
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
                LCS Studio
              </p>
              <p className="text-sm font-semibold tracking-tight">พื้นที่ทำงานทีม</p>
            </div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          <NavLinks items={mainNav} pathname={pathname} chatUnread={chatUnread} />
          <div className="pt-3 mt-3 border-t border-border">
            <p className="px-3 py-1 text-xs text-muted font-semibold">เพิ่มเติม</p>
            <NavLinks items={extraNav} pathname={pathname} chatUnread={chatUnread} />
          </div>
        </nav>
        {profile && (
          <div className="p-3 border-t border-border">
            <div className="flex items-center gap-3 px-3 py-2">
              <Avatar name={profile.display_name} src={profile.avatar_url} size="sm" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{profile.display_name}</p>
                <div className="flex flex-wrap items-center gap-1 mt-0.5">
                  <p className="text-xs text-muted truncate">@{profile.username}</p>
                  <ProfileRoleBadges profile={profile} size="xs" />
                </div>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl hover:bg-card-hover text-muted"
                aria-label="ออกจากระบบ"
              >
                <LogOut size={16} />
              </button>
            </div>
          </div>
        )}
      </aside>

      <header className="lg:hidden fixed top-0 inset-x-0 z-40 bg-sidebar border-b border-border pt-safe">
        <div className="flex items-center justify-between gap-2 px-3 h-14 max-w-[100vw]">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-muted hover:bg-card-hover hover:text-foreground"
              aria-label="เปิดเมนูทั้งหมด"
              aria-expanded={mobileMenuOpen}
            >
              <Menu size={20} />
            </button>
            <span className="font-semibold text-base truncate">{getPageTitle(pathname)}</span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-lg text-muted hover:text-accent touch-manipulation"
              aria-label="ค้นหา"
            >
              <Search size={18} />
            </button>
            <div className="hidden min-[390px]:block">
              <ThemeToggle />
            </div>
            <Suspense fallback={null}>
              <NotificationBell />
            </Suspense>
            {profile && (
              <div className="relative hidden min-[360px]:block" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen(!profileOpen)}
                  className="flex min-h-11 min-w-11 items-center justify-center rounded-full"
                  aria-label="เมนูโปรไฟล์"
                  aria-expanded={profileOpen}
                >
                  <Avatar name={profile.display_name} src={profile.avatar_url} size="sm" />
                </button>
                {profileOpen && (
                  <div className="absolute right-0 top-full mt-2 w-60 bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden">
                    <div className="px-4 py-3 border-b border-border">
                      <p className="text-sm font-medium truncate">{profile.display_name}</p>
                      <div className="flex flex-wrap items-center gap-1 mt-0.5">
                        <p className="text-xs text-muted">@{profile.username}</p>
                        <ProfileRoleBadges profile={profile} size="xs" />
                      </div>
                    </div>
                    <Link href="/settings" onClick={() => setProfileOpen(false)} className="flex min-h-11 items-center px-4 text-[0.9375rem] hover:bg-card-hover">ตั้งค่า</Link>
                    <Link href="/more" onClick={() => setProfileOpen(false)} className="flex min-h-11 items-center px-4 text-[0.9375rem] hover:bg-card-hover">เครื่องมือทั้งหมด</Link>
                    <button onClick={handleLogout} className="flex min-h-11 items-center gap-2 w-full px-4 text-[0.9375rem] text-(--status-red-fg) hover:bg-card-hover">
                      <LogOut size={16} /> ออกจากระบบ
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className={`flex-1 lg:ml-64 w-full min-w-0 ${
          isConversation
            ? "flex flex-col h-dvh max-h-dvh overflow-hidden"
            : "overflow-x-hidden"
        }`}
      >
        <div className="hidden lg:flex min-h-16 shrink-0 items-center gap-2 border-b border-border bg-card px-6 py-2">
          <div className="mr-auto min-w-0">
            <p className="truncate text-sm font-semibold">{getPageTitle(pathname)}</p>
            <p className="text-xs text-muted">Limit Code Studio</p>
          </div>
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="flex min-h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-muted hover:border-accent/30 hover:text-foreground"
          >
            <Search size={14} /> ค้นหา
            <kbd className="text-[10px] px-1 rounded bg-background border border-border">⌘K</kbd>
          </button>
          <ThemeToggle />
          <Suspense fallback={null}>
            <NotificationBell />
          </Suspense>
          <Link href="/settings" className="text-sm text-muted hover:text-foreground px-3 py-1.5 rounded-lg hover:bg-card-hover">ตั้งค่า</Link>
        </div>
        <div
          className={
            isConversation
              ? "flex-1 min-h-0 overflow-hidden flex flex-col pt-[calc(3.5rem+env(safe-area-inset-top))] lg:pt-0 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0"
              : "pt-[calc(3.5rem+env(safe-area-inset-top))] lg:pt-0 pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-6"
          }
        >
          <div
            className={`${isConversation ? "max-w-6xl" : "max-w-7xl"} mx-auto w-full ${
              isConversation
                ? "flex-1 min-h-0 flex flex-col px-3 sm:px-6 py-2 lg:py-3"
                : "px-4 sm:px-6 py-4 sm:py-6"
            }`}
          >
            {children}
          </div>
        </div>
      </main>

      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-sidebar border-t border-border pb-safe">
        <div className="flex items-stretch justify-around min-h-16 px-1">
          {mobileNav.map(({ href, label, icon: Icon }) => {
            const active = isNavActive(pathname, href);
            const showUnread = href === "/chat" && chatUnread > 0;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                aria-label={showUnread ? `${label} ${chatUnread} ข้อความยังไม่อ่าน` : label}
                className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 py-2 min-h-11 touch-manipulation ${
                  active ? "text-accent" : "text-muted"
                }`}
              >
                <span className="relative">
                  <Icon size={22} strokeWidth={active ? 2.5 : 2} />
                  {showUnread && (
                    <span className="absolute -right-3 -top-1.5 min-w-5 rounded-full bg-accent px-1 text-center text-[11px] font-bold leading-5 text-on-accent">
                      {chatUnread > 99 ? "99+" : chatUnread}
                    </span>
                  )}
                </span>
                <span className="text-xs font-medium leading-tight">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      <Drawer open={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} title="เมนูทั้งหมด">
        <div className="space-y-6">
          <div className="flex items-center gap-3 rounded-2xl bg-surface-soft p-3">
            <Logo size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">Limit Code Studio</p>
              <p className="text-sm text-muted">พื้นที่ทำงานทีม</p>
            </div>
            <ThemeToggle />
          </div>

          {profile && (
            <div className="flex items-center gap-3 px-1">
              <Avatar name={profile.display_name} src={profile.avatar_url} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-base font-semibold">{profile.display_name}</p>
                <div className="mt-0.5 flex flex-wrap items-center gap-1">
                  <p className="truncate text-sm text-muted">@{profile.username}</p>
                  <ProfileRoleBadges profile={profile} size="xs" />
                </div>
              </div>
            </div>
          )}

          <nav aria-label="เมนูหลักบนมือถือ" className="space-y-1">
            <p className="px-3 pb-1 text-sm font-semibold text-muted">ใช้บ่อย</p>
            <NavLinks items={mainNav} pathname={pathname} chatUnread={chatUnread} onNavigate={() => setMobileMenuOpen(false)} />
          </nav>

          <nav aria-label="เครื่องมือทั้งหมดบนมือถือ" className="space-y-1 border-t border-border pt-4">
            <p className="px-3 pb-1 text-sm font-semibold text-muted">เครื่องมือทั้งหมด</p>
            <NavLinks items={allExtraNav} pathname={pathname} chatUnread={chatUnread} onNavigate={() => setMobileMenuOpen(false)} />
          </nav>

          <button
            type="button"
            onClick={handleLogout}
            className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-(--status-red-fg) hover:bg-(--status-red-bg)"
          >
            <LogOut size={20} /> ออกจากระบบ
          </button>
        </div>
      </Drawer>

      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
