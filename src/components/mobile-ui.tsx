"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, MoreHorizontal, Search } from "lucide-react";
import { PageMenu, useDeepPage } from "@/components/PageBar";
import { Button, buttonClass } from "@/components/ui";
import { navItemFor } from "@/lib/nav";

/** กรอบของทุกหน้า: เต็มความกว้าง ขอบเท่ากัน · compact ใช้กับฟอร์มที่ยาวแล้วอ่านยาก */
export function PageShell({ children, width = "full", className = "" }: { children: React.ReactNode; width?: "compact" | "full"; className?: string }) {
  return (
    <div className={`page-body animate-fade-in space-y-4 px-4 pt-4 lg:space-y-6 lg:px-6 lg:pt-6 2xl:px-8 ${width === "compact" ? "[&>*:not(.page-bar)]:max-w-3xl" : ""} ${className}`}>
      {children}
    </div>
  );
}

export function getPageTitle(pathname: string): string {
  return navItemFor(pathname)?.label ?? "LCS Team";
}

/** ช่องค้นหาในแถบควบคุม */
export function SearchField({ label, value, onChange, className = "" }: { label: string; value: string; onChange: (value: string) => void; className?: string }) {
  return (
    <label className={`relative min-w-0 flex-1 lg:max-w-80 ${className}`}>
      <span className="sr-only">{label}</span>
      <Search size={16} aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
      <input type="search" value={value} onChange={(event) => onChange(event.target.value)} placeholder={label} className="min-h-11 w-full rounded-lg border border-control bg-card pl-9 pr-3 text-base placeholder:text-muted focus-visible:-outline-offset-1 lg:min-h-10 lg:text-sm" />
    </label>
  );
}

interface FilterTabsProps {
  tabs: { key: string; label: string; count?: number }[];
  active: string;
  onChange: (key: string) => void;
}

/** แท็บ filter — มือถือ wrap ได้ ไม่โดนตัด */
export function FilterTabs({ tabs, active, onChange }: FilterTabsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {tabs.map((tab) => {
        const label =
          tab.count !== undefined ? `${tab.label} (${tab.count})` : tab.label;
        return (
          <button
            key={tab.key}
            onClick={() => onChange(tab.key)}
            aria-pressed={active === tab.key}
            className={`px-3.5 py-2 rounded-xl text-sm font-medium transition-colors min-h-11 touch-manipulation ${
              active === tab.key
                ? "border border-accent bg-accent text-on-accent"
                : "border border-control bg-card text-foreground hover:bg-card-hover active:bg-card-hover"
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

export type PrimaryAction = { label: string; icon: React.ReactNode; onClick: () => void; disabled?: boolean };

interface PageHeaderProps {
  title: string;
  description?: string;
  /** หน้าลึก: กลับไปที่ไหน */
  back?: string;
  /** แท็บของหน้า */
  tabs?: React.ReactNode;
  /** ค้นหาและตัวกรอง */
  tools?: React.ReactNode;
  /** มือถือ: ยังไม่โชว์แถวเครื่องมือ รอให้กดเปิด */
  toolsClosed?: boolean;
  /** คำสั่งรอง: จอคอมเป็นปุ่ม มือถืออยู่ในเมนูจุดบนแถบบน */
  more?: RowMenuItem[];
  /** ปุ่มหลัก 1 ปุ่ม · มือถือเป็นปุ่มลอยมุมล่าง */
  primary?: PrimaryAction | false;
}

/** แถบควบคุมแถวเดียวของทุกหน้า: ชื่อ แท็บ เครื่องมือ ปุ่มหลัก */
export function PageHeader({ title, description, back, tabs, tools, toolsClosed = false, more = [], primary }: PageHeaderProps) {
  useDeepPage(title, back);
  // มือถือ: ไม่มีอะไรให้โชว์ในแถบนี้ ก็ไม่ต้องเหลือแถบว่าง
  const phoneBar = Boolean(tabs || (tools && !toolsClosed));
  return (
    <>
      {/* มือถือมีชื่อบนแถบกรมแล้ว ชื่อซ้ำเก็บไว้ให้โปรแกรมอ่านหน้าจอ */}
      <div data-deep={back ? "" : undefined} className={`page-bar -mx-4 -mt-4 bg-card lg:sticky lg:top-0 lg:z-30 lg:-mx-6 lg:-mt-6 lg:border-b lg:border-border 2xl:-mx-8 ${phoneBar ? "border-b border-border" : ""}`}>
        <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 px-4 lg:min-h-14 lg:px-6 lg:py-1 2xl:px-8 ${phoneBar ? "py-2" : ""}`}>
          {back && (
            <Link href={back} aria-label="กลับ" className="-mr-2 flex size-10 items-center justify-center rounded-lg text-muted hover:bg-card-hover hover:text-foreground max-lg:hidden">
              <ArrowLeft size={20} aria-hidden />
            </Link>
          )}
          <div className="min-w-0 max-lg:sr-only">
            <h1 className="truncate text-lg font-semibold">{title}</h1>
            {description && <p className="max-w-3xl truncate text-xs text-muted">{description}</p>}
          </div>
          {tabs && <div className="max-lg:w-full">{tabs}</div>}
          {tools && <div className={`flex min-w-0 flex-1 items-center justify-end gap-2 max-lg:basis-full ${toolsClosed ? "max-lg:hidden" : ""}`}>{tools}</div>}
          {(more.length > 0 || primary) && (
            <div className="flex shrink-0 items-center gap-2 max-lg:hidden lg:ml-auto">
              {more.map((item) => {
                const face = <>{item.icon}{item.label}</>;
                return item.href
                  ? <Link key={item.label} href={item.href} {...outside(item.href)} className={buttonClass("secondary")}>{face}</Link>
                  : <Button key={item.label} variant="secondary" onClick={item.onClick} disabled={item.disabled}>{face}</Button>;
              })}
              {primary && <Button data-primary onClick={primary.onClick} disabled={primary.disabled}>{primary.icon}{primary.label}</Button>}
            </div>
          )}
        </div>
      </div>
      {more.length > 0 && <PageMenu><RowMenu items={more} onRail /></PageMenu>}
      {primary && (back ? <FloatingAction {...primary} /> : <TabAction {...primary} />)}
    </>
  );
}

/** ปุ่มหลักบนมือถือ อยู่ในแถบล่างข้างเมนู จึงไม่บังเนื้อหา */
export function TabAction({ label, icon, onClick, disabled }: PrimaryAction) {
  return (
    <button type="button" data-primary aria-label={label} onClick={onClick} disabled={disabled} className="tab-action fixed m-0! bottom-[calc(0.5rem+env(safe-area-inset-bottom,0px))] right-3 z-45 flex size-12 touch-manipulation items-center justify-center rounded-full bg-accent text-on-accent active:scale-[0.97] disabled:opacity-50 lg:hidden">
      {icon}
    </button>
  );
}

/** ปุ่มหลักของหน้าลึกที่ไม่มีแถบล่าง · เลื่อนลงแล้วหลบ ไม่บังแถวที่กำลังอ่าน */
function FloatingAction({ label, icon, onClick, disabled }: PrimaryAction) {
  const [away, setAway] = useState(false);
  useEffect(() => {
    let from: Element | null = null;
    let last = 0;
    // รวมกล่องที่เลื่อนในตัวเอง เช่น ช่องของกระดาน
    const onScroll = (event: Event) => {
      const box = event.target instanceof Element ? event.target : document.documentElement;
      const now = box.scrollTop;
      if (box !== from) { from = box; last = 0; }
      if (Math.abs(now - last) < 8) return;
      setAway(now > last && now > 40);
      last = now;
    };
    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, []);
  return (
    <button
      type="button"
      data-primary
      data-away={away || undefined}
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="floating-action fixed right-4 z-30 flex size-14 touch-manipulation items-center justify-center rounded-full bg-accent text-on-accent shadow-(--shadow-float) transition-[translate,opacity] duration-200 active:scale-[0.97] disabled:opacity-50 data-away:pointer-events-none data-away:translate-y-24 data-away:opacity-0 focus-visible:translate-y-0 focus-visible:opacity-100 lg:hidden bottom-[calc(1rem+env(safe-area-inset-bottom,0px))]"
    >
      {icon}
    </button>
  );
}

interface SegmentedTabsProps<T extends string> {
  label: string;
  tabs: { key: T; label: string; count?: number }[];
  active: T;
  onChange: (key: T) => void;
}

/** สลับมุมมองหลักของหน้า 2–4 แบบ มีแถบเลื่อนบอกว่าอยู่อันไหน */
export function SegmentedTabs<T extends string>({ label, tabs, active, onChange }: SegmentedTabsProps<T>) {
  const index = Math.max(0, tabs.findIndex((tab) => tab.key === active));
  return (
    <div
      role="group"
      aria-label={label}
      className="relative grid rounded-lg bg-surface-raised p-1 max-sm:w-full sm:inline-grid"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="segment-thumb absolute inset-y-1 left-1 rounded-md bg-card"
        style={{ width: `calc((100% - 0.5rem) / ${tabs.length})`, transform: `translateX(${index * 100}%)` }}
      />
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          data-tab={tab.key}
          aria-pressed={tab.key === active}
          onClick={() => onChange(tab.key)}
          className={`relative flex min-h-11 touch-manipulation lg:min-h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-medium transition-colors sm:px-5 ${
            tab.key === active ? "text-foreground" : "text-muted hover:text-foreground"
          }`}
        >
          {tab.label}
          {tab.count !== undefined && <span className="text-xs tabular-nums text-muted">{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}

export type QuickAction = {
  href?: string;
  onClick?: () => void;
  label: string;
  icon: React.ReactNode;
  className?: string;
};

/** ปุ่มใหญ่ 2x2 สำหรับ action หลัก */
export function QuickActionGrid({ actions }: { actions: QuickAction[] }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {actions.map((a) => {
        const cls = `flex flex-col items-center gap-2 p-4 rounded-2xl border-2 active:scale-[0.98] transition-all touch-manipulation ${a.className ?? "border-border bg-card hover:bg-card-hover"}`;
        const inner = (
          <>
            {a.icon}
            <span className="font-semibold text-sm text-center">{a.label}</span>
          </>
        );
        if (a.href) {
          return (
            <Link key={a.label} href={a.href} className={cls}>
              {inner}
            </Link>
          );
        }
        return (
          <button key={a.label} type="button" onClick={a.onClick} className={cls}>
            {inner}
          </button>
        );
      })}
    </div>
  );
}

export type RowMenuItem = {
  label: string;
  icon?: React.ReactNode;
  onClick?: () => void;
  /** ใช้แทน onClick เมื่อเป็นลิงก์ */
  href?: string;
  danger?: boolean;
  disabled?: boolean;
};

const outside = (href: string) => (href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {});

/** เมนู ⋯ สำหรับ action รอง — ลดปุ่มรกบนมือถือ */
export function RowMenu({ items, onRail = false }: { items: RowMenuItem[]; onRail?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function close(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      setOpen(false);
      ref.current?.querySelector("button")?.focus();
    }
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`flex size-11 touch-manipulation items-center justify-center rounded-lg transition-colors lg:size-10 ${onRail ? "active:bg-rail-hover" : "text-muted hover:bg-card-hover hover:text-foreground"}`}
        aria-label="เมนู"
      >
        <MoreHorizontal size={20} aria-hidden />
      </button>
      {open && (
        <div className="menu-pop off-rail absolute right-0 top-full z-50 mt-1 min-w-52 rounded-2xl border border-border bg-card py-1 text-sm text-foreground shadow-(--shadow-float)">
          {items.map((item) => {
            const look = `flex min-h-11 w-full touch-manipulation items-center gap-3 px-4 py-2 text-left lg:min-h-10 ${item.danger ? "text-(--status-red-fg) hover:bg-(--status-red-bg)" : "hover:bg-card-hover"}`;
            const face = <>{item.icon && <span aria-hidden className={item.danger ? "" : "text-muted"}>{item.icon}</span>}{item.label}</>;
            return item.href
              ? <Link key={item.label} href={item.href} {...outside(item.href)} onClick={() => setOpen(false)} className={look}>{face}</Link>
              : <button key={item.label} type="button" disabled={item.disabled} className={`${look} disabled:opacity-50`} onClick={() => { setOpen(false); item.onClick?.(); }}>{face}</button>;
          })}
        </div>
      )}
    </div>
  );
}
