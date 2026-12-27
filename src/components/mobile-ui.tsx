"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { navItemFor } from "@/lib/nav";

export function PageShell({
  children,
  width = "wide",
  className = "",
}: {
  children: React.ReactNode;
  width?: "compact" | "medium" | "wide" | "full";
  className?: string;
}) {
  const widths = {
    compact: "max-w-2xl",
    medium: "max-w-4xl",
    wide: "max-w-6xl",
    full: "max-w-none",
  };
  return (
    <div className={`mx-auto w-full space-y-4 sm:space-y-6 animate-fade-in ${widths[width]} ${className}`}>
      {children}
    </div>
  );
}

export function getPageTitle(pathname: string): string {
  return navItemFor(pathname)?.label ?? "LCS Team";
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
                ? "border border-accent bg-accent text-on-accent shadow-sm"
                : "border border-border bg-card text-foreground hover:border-accent/60 hover:bg-card-hover active:bg-card-hover"
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

interface FilterSelectProps {
  label?: string;
  value: string;
  onChange: (key: string) => void;
  options: { key: string; label: string; count?: number }[];
}

/** Dropdown filter — ใช้บนมือถือแทนแท็บเยอะๆ */
export function FilterSelect({ label, value, onChange, options }: FilterSelectProps) {
  return (
    <div className="flex items-center gap-2">
      {label && <span className="text-sm text-muted shrink-0">{label}</span>}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-card border border-border text-base min-h-11 touch-manipulation"
      >
        {options.map((o) => (
          <option key={o.key} value={o.key}>
            {o.count !== undefined ? `${o.label} (${o.count})` : o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface PageHeaderProps {
  title: string;
  description?: string;
  /** ปุ่มหลักของหน้า 1 ปุ่ม */
  action?: React.ReactNode;
}

/** หัวหน้าเพจบรรทัดเดียว: ไอคอนประจำเมนู ชื่อหน้า และปุ่มหลัก */
export function PageHeader({ title, description, action }: PageHeaderProps) {
  const item = navItemFor(usePathname());
  // มือถือมีชื่อเมนูอยู่บนแถบหัวแล้ว ชื่อซ้ำจึงเก็บไว้ให้โปรแกรมอ่านหน้าจออย่างเดียว
  const repeated = item?.label === title;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className={`flex min-w-0 items-center gap-3 ${repeated ? "max-sm:sr-only" : ""}`}>
        {item && (
          <span data-tone={item.tone} className="menu-chip max-sm:hidden" aria-hidden>
            <item.icon size={20} />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-xl font-semibold leading-snug wrap-anywhere sm:text-2xl">{title}</h1>
          {description && <p className="max-w-2xl text-sm text-muted max-sm:hidden">{description}</p>}
        </div>
      </div>
      {action && <div className="flex flex-wrap items-center gap-2 max-sm:w-full [&>a]:max-sm:flex-1 [&>button]:max-sm:flex-1 [&>a>button]:max-sm:w-full">{action}</div>}
    </div>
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
      className="relative grid rounded-2xl border border-border bg-surface-soft p-1 max-sm:w-full sm:inline-grid"
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
    >
      <span
        aria-hidden
        className="segment-thumb absolute inset-y-1 left-1 rounded-xl bg-card shadow-(--shadow-card)"
        style={{ width: `calc((100% - 0.5rem) / ${tabs.length})`, transform: `translateX(${index * 100}%)` }}
      />
      {tabs.map((tab) => (
        <button
          key={tab.key}
          type="button"
          aria-pressed={tab.key === active}
          onClick={() => onChange(tab.key)}
          className={`relative flex min-h-10 touch-manipulation items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-medium transition-colors sm:px-5 ${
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
  onClick: () => void;
  danger?: boolean;
};

/** เมนู ⋯ สำหรับ action รอง — ลดปุ่มรกบนมือถือ */
export function RowMenu({ items }: { items: RowMenuItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function close(e: PointerEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="p-2.5 rounded-xl border border-border hover:bg-card-hover text-muted touch-manipulation min-h-11 min-w-11 flex items-center justify-center"
        aria-label="เมนู"
      >
        <MoreHorizontal size={18} />
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 min-w-48 bg-card border border-border rounded-xl shadow-xl py-1 text-[0.9375rem]">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              className={`w-full flex min-h-11 items-center gap-2.5 px-4 py-2.5 hover:bg-card-hover text-left touch-manipulation ${
                item.danger ? "text-(--status-red-fg) hover:bg-(--status-red-bg)" : ""
              }`}
              onClick={() => {
                setOpen(false);
                item.onClick();
              }}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
