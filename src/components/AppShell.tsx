"use client";

import { usePathname } from "next/navigation";
import { MenuLink } from "./MenuLink";
import { PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { InAppNotificationToasts } from "./InAppNotificationToasts";
import { CommandPalette } from "./CommandPalette";
import { ActionFeedbackProvider } from "./workspace/ActionFeedback";
import { createClient } from "@/lib/supabase/client";
import { clearData } from "@/lib/data/use-data";
import { Logo } from "./Logo";
import { NotificationProvider, useNotifications } from "./NotificationProvider";
import { NotificationBell } from "./NotificationBell";
import { UserMenu } from "./UserMenu";
import { getPageTitle } from "./mobile-ui";
import { usePresenceHeartbeat } from "@/hooks/usePresenceHeartbeat";
import { MAIN_NAV, EXTRA_NAV, MOBILE_NAV, activeHref, filterNavByAccess, type NavItem } from "@/lib/nav";
import { RoleProvider, useRole } from "./RoleProvider";
import type { Profile } from "@/lib/types";

const SIDEBAR_KEY = "lcs-sidebar-small";
const SIDEBAR_EVENT = "lcs:sidebar";

function subscribeSidebar(onChange: () => void) {
  window.addEventListener(SIDEBAR_EVENT, onChange);
  return () => window.removeEventListener(SIDEBAR_EVENT, onChange);
}

function readSidebar() {
  try { return localStorage.getItem(SIDEBAR_KEY) === "1"; } catch { return false; }
}

function toggleSidebar() {
  try { localStorage.setItem(SIDEBAR_KEY, readSidebar() ? "0" : "1"); } catch { /* จำค่าไม่ได้ก็ยังใช้งานได้ */ }
  window.dispatchEvent(new Event(SIDEBAR_EVENT));
}

function UnreadBadge({ count, className = "" }: { count: number; className?: string }) {
  if (count <= 0) return null;
  const text = count > 99 ? "99+" : String(count);
  // key เปลี่ยนเมื่อตัวเลขเปลี่ยน เพื่อให้เด้งบอกหนึ่งครั้ง
  return (
    <span key={text} className={`badge-pop min-w-5 rounded-full bg-accent px-1.5 text-center text-xs font-semibold leading-5 text-on-accent ${className}`}>
      {text}
    </span>
  );
}

function SideLinks({ items, active, small, chatUnread }: { items: NavItem[]; active?: string; small: boolean; chatUnread: number }) {
  return items.map(({ href, label, icon: Icon, tone }) => {
    const current = active === href;
    const unread = href === "/chat" ? chatUnread : 0;
    return (
      <MenuLink
        key={href}
        href={href}
        title={small ? label : undefined}
        aria-label={unread > 0 ? `${label} ${unread} ข้อความยังไม่อ่าน` : label}
        aria-current={current ? "page" : undefined}
        data-tone={tone}
        className={`menu-link relative flex min-h-11 items-center gap-3 rounded-xl text-[0.9375rem] font-medium ${small ? "justify-center px-0" : "px-2.5"} ${
          current ? "menu-link-active" : "text-muted hover:bg-card-hover hover:text-foreground"
        }`}
      >
        <span className="menu-icon"><Icon size={18} /></span>
        {!small && <span className="flex-1 truncate">{label}</span>}
        <UnreadBadge count={unread} className={small ? "absolute right-0.5 top-0" : ""} />
      </MenuLink>
    );
  });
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
          <Shell>{children}</Shell>
        </ActionFeedbackProvider>
      </RoleProvider>
    </NotificationProvider>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { profile, can } = useRole();
  const { chatUnread } = useNotifications();
  const [searchOpen, setSearchOpen] = useState(false);
  const small = useSyncExternalStore(subscribeSidebar, readSidebar, () => false);
  const isConversation = pathname === "/chat" || pathname.startsWith("/chat/") || pathname === "/assistant";

  const mainNav = filterNavByAccess(MAIN_NAV, can);
  const extraNav = filterNavByAccess(EXTRA_NAV, can);
  const sideActive = activeHref(pathname, [...mainNav, ...extraNav]);
  const mobileActive = activeHref(pathname, MOBILE_NAV);

  usePresenceHeartbeat();

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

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

      <aside className={`fixed inset-y-0 left-0 hidden flex-col overflow-y-auto border-r border-border bg-sidebar lg:flex ${small ? "w-18" : "w-60"}`}>
        <div className={`flex h-16 shrink-0 items-center gap-3 ${small ? "justify-center" : "px-4"}`}>
          <Logo size="sm" />
          {!small && <p className="truncate font-semibold">LCS Team</p>}
        </div>
        <nav aria-label="เมนูหลัก" className="flex-1 space-y-1 px-3 py-2">
          <SideLinks items={mainNav} active={sideActive} small={small} chatUnread={chatUnread} />
          <div className="mt-3 space-y-1 border-t border-border pt-3">
            {!small && <p className="px-2.5 pb-1 text-xs font-semibold text-muted">เพิ่มเติม</p>}
            <SideLinks items={extraNav} active={sideActive} small={small} chatUnread={chatUnread} />
          </div>
        </nav>
        <div className="p-3">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={small ? "ขยายแถบเมนู" : "ย่อแถบเมนู"}
            title={small ? "ขยายแถบเมนู" : undefined}
            className={`flex min-h-11 w-full items-center gap-3 rounded-xl text-sm text-muted hover:bg-card-hover hover:text-foreground ${small ? "justify-center" : "px-3.5"}`}
          >
            {small ? <PanelLeftOpen size={18} /> : <><PanelLeftClose size={18} /> ย่อแถบเมนู</>}
          </button>
        </div>
      </aside>

      <main
        id="main-content"
        tabIndex={-1}
        className={`w-full min-w-0 flex-1 ${small ? "lg:ml-18" : "lg:ml-60"} ${
          isConversation ? "flex h-dvh max-h-dvh flex-col overflow-hidden" : "overflow-x-clip"
        }`}
      >
        <header className={`${isConversation ? "relative" : "sticky"} top-0 z-40 shrink-0 border-b border-border bg-sidebar pt-safe lg:bg-background lg:pt-0`}>
          <div className="flex h-14 items-center gap-1 px-3 sm:px-6">
            <p className="mr-auto min-w-0 truncate pl-1 text-base font-semibold lg:hidden">{getPageTitle(pathname)}</p>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="ค้นหา"
              className="flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl text-sm text-muted hover:bg-card-hover hover:text-foreground lg:mr-auto lg:w-80 lg:justify-start lg:border lg:border-border lg:bg-card lg:px-3.5"
            >
              <Search size={18} />
              <span className="max-lg:hidden">ค้นหางาน โปรเจกต์ ข้อความ</span>
              <kbd className="ml-auto rounded-md border border-border bg-background px-1.5 text-xs max-lg:hidden">Ctrl K</kbd>
            </button>
            <Suspense fallback={null}>
              <NotificationBell />
            </Suspense>
            <UserMenu />
          </div>
        </header>
        <div
          className={
            isConversation
              ? "flex min-h-0 flex-1 flex-col overflow-hidden pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0"
              : "pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-8"
          }
        >
          <div
            className={`mx-auto w-full ${
              isConversation
                ? "flex min-h-0 max-w-none flex-1 flex-col px-3 py-2 lg:px-4 lg:py-3"
                : "max-w-7xl px-4 py-4 sm:px-6 sm:py-6"
            }`}
          >
            {children}
          </div>
        </div>
      </main>

      <nav aria-label="เมนูหลัก" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-sidebar pb-safe lg:hidden">
        <div className="grid min-h-16 grid-cols-5 px-1">
          {MOBILE_NAV.map(({ href, label, icon: Icon, tone }) => {
            const current = mobileActive === href;
            const unread = href === "/chat" ? chatUnread : 0;
            const text = href === "/chat" ? "แชท" : label;
            return (
              <MenuLink
                key={href}
                href={href}
                data-tone={tone}
                aria-current={current ? "page" : undefined}
                aria-label={unread > 0 ? `${text} ${unread} ข้อความยังไม่อ่าน` : text}
                className={`menu-tab relative flex min-h-11 touch-manipulation flex-col items-center justify-center gap-1 py-1.5 ${
                  current ? "menu-tab-active font-semibold" : "text-muted"
                }`}
              >
                <span className="menu-tab-icon relative">
                  <Icon size={20} />
                  <UnreadBadge count={unread} className="absolute -right-3 -top-2" />
                </span>
                <span className="text-xs leading-tight">{text}</span>
              </MenuLink>
            );
          })}
        </div>
      </nav>

      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
