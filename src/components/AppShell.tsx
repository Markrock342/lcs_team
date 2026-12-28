"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MenuLink } from "./MenuLink";
import { ArrowLeft, PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import { Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { InAppNotificationToasts } from "./InAppNotificationToasts";
import { CommandPalette } from "./CommandPalette";
import { ActionFeedbackProvider } from "./workspace/ActionFeedback";
import { createClient } from "@/lib/supabase/client";
import { clearData } from "@/lib/data/use-data";
import { Logo } from "./Logo";
import { NotificationProvider, useNotifications } from "./NotificationProvider";
import { NotificationBell } from "./NotificationBell";
import { PageBarProvider, PageMenuSlot, usePageBar } from "./PageBar";
import { UserMenu } from "./UserMenu";
import { getPageTitle } from "./mobile-ui";
import { useKeyboardInset } from "@/hooks/useKeyboardInset";
import { usePresenceHeartbeat } from "@/hooks/usePresenceHeartbeat";
import { MAIN_NAV, EXTRA_NAV, HIDDEN_NAV, MOBILE_NAV, activeHref, filterNavByAccess, type NavItem } from "@/lib/nav";
import { RoleProvider, useRole } from "./RoleProvider";
import type { Profile } from "@/lib/types";

const EXTRA_GAP = 40;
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
    <span key={text} className={`badge-pop min-w-5 rounded-full bg-(--badge) px-1.5 text-center text-xs font-semibold leading-5 text-(--badge-fg) ${className}`}>
      {text}
    </span>
  );
}

function SideLinks({ items, active, small, chatUnread }: { items: NavItem[]; active?: string; small: boolean; chatUnread: number }) {
  return items.map(({ href, label, icon: Icon }) => {
    const current = active === href;
    const unread = href === "/chat" ? chatUnread : 0;
    return (
      <MenuLink
        key={href}
        href={href}
        title={small ? label : undefined}
        aria-label={unread > 0 ? `${label} ${unread} ข้อความยังไม่อ่าน` : label}
        aria-current={current ? "page" : undefined}
        className={`menu-link relative flex h-10 items-center gap-3 rounded-lg text-sm font-medium ${small ? "justify-center px-0" : "px-3"} ${
          current ? "text-rail-fg" : "text-rail-muted hover:bg-rail-hover hover:text-rail-fg"
        }`}
      >
        <Icon size={18} aria-hidden />
        {!small && <span className="flex-1 truncate">{label}</span>}
        {small ? unread > 0 && <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-(--badge)" /> : <UnreadBadge count={unread} />}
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
          <PageBarProvider>
            <Shell>{children}</Shell>
          </PageBarProvider>
        </ActionFeedbackProvider>
      </RoleProvider>
    </NotificationProvider>
  );
}

const BACK = "-ml-3 flex size-11 shrink-0 items-center justify-center rounded-lg text-rail-fg active:bg-rail-hover";

function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { profile, can } = useRole();
  const { chatUnread } = useNotifications();
  const bar = usePageBar();
  const [searchOpen, setSearchOpen] = useState(false);
  const small = useSyncExternalStore(subscribeSidebar, readSidebar, () => false);
  const isConversation = pathname === "/chat" || pathname.startsWith("/chat/") || pathname === "/assistant";

  const mainNav = filterNavByAccess(MAIN_NAV, can);
  const extraNav = filterNavByAccess(EXTRA_NAV, can);
  const sideActive = activeHref(pathname, [...mainNav, ...extraNav]);
  const mobileActive = activeHref(pathname, MOBILE_NAV);
  // ตำแหน่งแถบที่เลือก: แถวละ 44px (สูง 40 เว้น 4) กลุ่มเพิ่มเติมถัดลงไปอีก
  const mainAt = mainNav.findIndex((item) => item.href === sideActive);
  const extraAt = extraNav.findIndex((item) => item.href === sideActive);
  const markAt = mainAt >= 0 ? mainAt * 44 : extraAt >= 0 ? (mainNav.length + extraAt) * 44 + EXTRA_GAP : null;
  // หน้าที่ไม่มีในเมนูมือถือ เช่น ตั้งค่า ต้องมีทางกลับ
  const back = bar?.back ?? (HIDDEN_NAV.some((item) => pathname === item.href) ? "/more" : undefined);
  const deep = Boolean(bar?.back);

  usePresenceHeartbeat();
  useKeyboardInset();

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
    <div className={`min-h-dvh lg:pl-(--rail-width) ${small ? "rail-small" : ""}`}>
      <a
        href="#main-content"
        className="fixed left-3 top-3 z-50 -translate-y-20 rounded-lg bg-accent px-4 py-2 font-semibold text-on-accent transition-transform focus-visible:translate-y-0"
      >
        ข้ามไปเนื้อหา
      </a>
      {profile && (
        <Suspense fallback={null}>
          <InAppNotificationToasts />
        </Suspense>
      )}

      <aside className="on-rail fixed inset-y-0 left-0 z-40 hidden w-(--rail-width) flex-col bg-rail text-rail-muted lg:flex">
        <div className={`flex h-14 shrink-0 items-center gap-2.5 ${small ? "justify-center" : "pl-4 pr-5"}`}>
          <Logo size="xs" />
          {!small && <p className="flex-1 truncate font-semibold text-rail-fg">LCS Team</p>}
          {!small && <Suspense fallback={null}><NotificationBell /></Suspense>}
        </div>
        <div className="space-y-1 px-3 pb-3">
          {small && <Suspense fallback={null}><NotificationBell /></Suspense>}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="ค้นหา"
            title={small ? "ค้นหา" : undefined}
            className={`menu-link flex h-10 w-full items-center gap-3 rounded-lg text-sm hover:text-rail-fg ${small ? "justify-center hover:bg-rail-hover" : "bg-rail-hover px-3 hover:bg-rail-active"}`}
          >
            <Search size={18} aria-hidden />
            {!small && <><span className="flex-1 text-left">ค้นหา</span><kbd className="text-xs">Ctrl K</kbd></>}
          </button>
        </div>
        <nav aria-label="เมนูหลัก" className="relative min-h-0 flex-1 overflow-y-auto px-3">
          <div className="relative">
            {markAt !== null && <span aria-hidden className="rail-mark absolute inset-x-0 top-0 h-10 rounded-lg bg-rail-active" style={{ transform: `translateY(${markAt}px)` }} />}
            <div className="space-y-1"><SideLinks items={mainNav} active={sideActive} small={small} chatUnread={chatUnread} /></div>
            <div className="flex h-11 items-center px-3 text-xs" aria-hidden={small}>
              {small ? <span className="h-px w-full bg-rail-line" /> : "เพิ่มเติม"}
            </div>
            <div className="space-y-1"><SideLinks items={extraNav} active={sideActive} small={small} chatUnread={chatUnread} /></div>
          </div>
        </nav>
        <div className={`flex shrink-0 items-center gap-1 border-t border-rail-line p-2 ${small ? "flex-col" : ""}`}>
          <UserMenu wide={!small} />
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={small ? "ขยายแถบเมนู" : "ย่อแถบเมนู"}
            title={small ? "ขยายแถบเมนู" : "ย่อแถบเมนู"}
            className="menu-link flex size-10 shrink-0 items-center justify-center rounded-lg hover:bg-rail-hover hover:text-rail-fg"
          >
            {small ? <PanelLeftOpen size={18} aria-hidden /> : <PanelLeftClose size={18} aria-hidden />}
          </button>
        </div>
      </aside>

      <div className={isConversation ? "flex h-[calc(100dvh-var(--keyboard))] flex-col overflow-hidden" : ""}>
        <header className="on-rail sticky top-0 z-40 shrink-0 bg-rail pt-safe text-rail-muted lg:hidden">
          <div className="flex h-13 items-center pl-4 pr-1.5">
            {back && (bar?.onBack
              ? <button type="button" onClick={bar.onBack} aria-label={bar.backLabel ?? "กลับ"} className={BACK}><ArrowLeft size={22} aria-hidden /></button>
              : <Link href={back} aria-label="กลับ" className={BACK}><ArrowLeft size={22} aria-hidden /></Link>
            )}
            <p className="mr-auto min-w-0 truncate text-lg font-semibold text-rail-fg">{bar?.title ?? getPageTitle(pathname)}</p>
            <button type="button" onClick={() => setSearchOpen(true)} aria-label="ค้นหา" className="flex size-11 shrink-0 items-center justify-center rounded-lg active:bg-rail-hover">
              <Search size={20} aria-hidden />
            </button>
            <NotificationBell link />
            <PageMenuSlot />
            {!deep && <UserMenu />}
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className={isConversation
            ? `flex min-h-0 flex-1 flex-col overflow-hidden bg-card lg:pb-0 ${deep ? "pb-safe" : "pb-(--tabs-space)"}`
            : `min-w-0 overflow-x-clip lg:pb-8 ${deep ? "pb-[calc(6rem+env(safe-area-inset-bottom,0px))]" : "pb-[calc(var(--tabbar)+6rem+env(safe-area-inset-bottom,0px))]"}`}
        >
          {children}
        </main>
      </div>

      {!deep && (
        <nav aria-label="เมนูหลัก" className="tabbar fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-safe lg:hidden">
          <div className="grid h-(--tabbar) grid-cols-5 px-1">
            {MOBILE_NAV.map(({ href, label, icon: Icon }) => {
              const current = mobileActive === href;
              const unread = href === "/chat" ? chatUnread : 0;
              const text = href === "/chat" ? "แชท" : label;
              return (
                <MenuLink
                  key={href}
                  href={href}
                  aria-current={current ? "page" : undefined}
                  aria-label={unread > 0 ? `${text} ${unread} ข้อความยังไม่อ่าน` : text}
                  className={`menu-link relative flex touch-manipulation flex-col items-center justify-center gap-0.5 ${current ? "font-semibold text-accent" : "text-muted"}`}
                >
                  <span className={`menu-link relative flex h-7 w-14 items-center justify-center rounded-full ${current ? "bg-accent-soft" : ""}`}>
                    <Icon size={20} aria-hidden />
                    <UnreadBadge count={unread} className="absolute -top-1 left-9" />
                  </span>
                  <span className="text-xs">{text}</span>
                </MenuLink>
              );
            })}
          </div>
        </nav>
      )}

      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
