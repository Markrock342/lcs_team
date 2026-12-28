"use client";

import Image from "next/image";
import { CalendarDays, ChevronDown, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type HTMLAttributes, type RefObject } from "react";
import type {
  ClientStatus,
  SalesStage,
  TaskStatus,
  Profile,
} from "@/lib/types";
import { getProfileDisplayRoles } from "@/lib/profile-display";
import { useBackToClose, useDragToClose, useExitMotion } from "@/lib/overlay";
import { StageLabel } from "@/components/StageRing";
import {
  CLIENT_STATUS_COLORS,
  CLIENT_STATUS_LABELS,
  SALES_STAGE_COLORS,
  SALES_STAGE_LABELS,
  ROLE_LABELS,
  ROLE_COLORS,
} from "@/lib/constants";

function classes(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function trapFocus(container: HTMLElement, event: KeyboardEvent) {
  if (event.key !== "Tab") return;
  const nodes = [...container.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (el) => el.offsetParent !== null || el === document.activeElement
  );
  if (!nodes.length) return;
  const first = nodes[0];
  const last = nodes[nodes.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

export function useDialogFocus(open: boolean, onClose: () => void, dialogRef: RefObject<HTMLElement | null>) {
  const onCloseRef = useRef(onClose);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  useBackToClose(open, onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    // ช่องแรกที่ต้องกรอก (ถ้าระบุไว้) พร้อมพิมพ์ทันที
    (dialogRef.current?.querySelector<HTMLElement>("[data-autofocus]") ?? dialogRef.current)?.focus();
    // ล็อกการเลื่อนของหน้าหลังขณะเปิด dialog (กันพื้นหลังไหลบนมือถือ)
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      // ซ้อนกันหลายชั้น: ปุ่ม Esc ปิดเฉพาะชั้นบนสุด
      const layers = document.querySelectorAll('[aria-modal="true"], dialog[open]');
      if (layers[layers.length - 1] !== dialogRef.current) return;
      if (event.key === "Escape") {
        // กันเบราว์เซอร์สั่งปิดซ้ำอีกรอบผ่าน CloseWatcher
        event.preventDefault();
        onCloseRef.current();
      }
      if (dialogRef.current) trapFocus(dialogRef.current, event);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      previousFocusRef.current?.focus();
    };
  }, [open, dialogRef]);
}

export function Card({
  interactive = false,
  className,
  ...props
}: HTMLAttributes<HTMLElement> & { interactive?: boolean }) {
  return (
    <section
      {...props}
      className={classes(interactive ? "job-jacket" : "ticket-card", className)}
    />
  );
}

export function CardHeader({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex min-h-13 items-center justify-between gap-4 border-b border-border px-4 py-2">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          {icon}
          <span className="line-clamp-2 wrap-anywhere">{title}</span>
        </h2>
        {description && <p className="mt-0.5 text-sm text-muted max-sm:hidden">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </header>
  );
}

export type StatusTone = "slate" | "blue" | "amber" | "violet" | "green" | "red";

export function StatusStamp({
  label,
  tone = "slate",
  className,
}: {
  label: string;
  tone?: StatusTone;
  className?: string;
}) {
  return (
    <span className={classes("status-stamp", `status-${tone}`, className)}>
      {label}
    </span>
  );
}

function toneFromClass(value: string): StatusTone {
  return value.replace("status-", "") as StatusTone;
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  return <StageLabel status={status} className="text-sm font-medium text-foreground" />;
}

export function ClientStatusBadge({ status }: { status: ClientStatus }) {
  return <StatusStamp label={CLIENT_STATUS_LABELS[status]} tone={toneFromClass(CLIENT_STATUS_COLORS[status])} />;
}

export function SalesStageBadge({ stage }: { stage: SalesStage }) {
  return <StatusStamp label={SALES_STAGE_LABELS[stage]} tone={toneFromClass(SALES_STAGE_COLORS[stage])} />;
}

export function ProfileRoleBadges({
  profile,
  size = "sm",
}: {
  profile: Pick<Profile, "role" | "display_roles" | "custom_tags" | "account_type">;
  size?: "sm" | "xs";
}) {
  if (profile.account_type === "BOT") return <span className="inline-flex rounded-md bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">AI Assistant</span>;
  const roles = getProfileDisplayRoles(profile);
  const text = size === "xs" ? "text-xs px-1.5 py-0.5" : "text-xs px-2 py-0.5";
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {roles.map((role) => (
        <span
          key={role}
          className={`inline-flex items-center rounded-md font-medium ${text} ${ROLE_COLORS[role]}`}
        >
          {ROLE_LABELS[role]}
        </span>
      ))}
      {(profile.custom_tags ?? []).map((tag) => (
        <span key={`custom-${tag}`} title="ป้ายทีมกำหนดเอง"
          className={`inline-flex max-w-full items-center break-words rounded-md bg-surface-soft font-medium text-muted ${text}`}>
          {tag}
        </span>
      ))}
    </span>
  );
}

export function Avatar({
  name,
  src,
  size = "md",
}: {
  name: string;
  src?: string | null;
  size?: "xs" | "sm" | "md" | "lg";
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  // ชื่อไทยใช้สองตัวแรกของชื่อเล่น คนที่ขึ้นต้นด้วยพยัญชนะเดียวกันจึงยังแยกกันได้
  const initials = /^[ก-๙]/.test(name) ? name.slice(0, 2) : name.split(" ").map((word) => word[0]).join("").slice(0, 2).toUpperCase();

  const sizeClass = {
    xs: "w-6 h-6 text-xs",
    sm: "w-7 h-7 text-xs",
    md: "w-9 h-9 text-sm",
    lg: "w-12 h-12 text-base",
  }[size];

  const px = { xs: 24, sm: 28, md: 36, lg: 48 }[size];

  if (src && failedSrc !== src) {
    return (
      <Image
        src={src}
        alt={name}
        width={px}
        height={px}
        className={`${sizeClass} rounded-full object-cover shrink-0`}
        onError={() => setFailedSrc(src)}
      />
    );
  }

  const colors = [
    "bg-(--avatar-1)",
    "bg-(--avatar-2)",
    "bg-(--avatar-3)",
    "bg-(--avatar-4)",
    "bg-(--avatar-5)",
  ];
  const colorIndex = [...name].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 0) % colors.length;

  return (
    <div
      className={`${sizeClass} ${colors[colorIndex]} rounded-full flex items-center justify-center font-semibold text-white shrink-0`}
    >
      {initials}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 px-4 py-12 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent" aria-hidden>
        {icon}
      </div>
      <div className="space-y-1">
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="text-sm text-muted max-w-sm">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function PageLoader({ label = "กำลังโหลด..." }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-24 text-muted" role="status" aria-live="polite">
      <span className="w-7 h-7 border-2 border-accent border-t-transparent rounded-full animate-spin" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function ErrorState({
  title = "ไม่สามารถโหลดข้อมูลได้",
  description,
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rounded-2xl bg-(--status-red-bg) p-4 text-(--status-red-fg)" role="alert">
      <p className="font-semibold">{title}</p>
      {description && <p className="mt-1 text-sm">{description}</p>}
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-3 min-h-11 rounded-lg bg-card px-4 text-sm font-semibold text-foreground hover:bg-card-hover lg:min-h-10">
          ลองอีกครั้ง
        </button>
      )}
    </div>
  );
}

export function MetricTile({
  label,
  value,
  icon,
}: {
  label: string;
  value: React.ReactNode;
  icon?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl bg-surface-soft p-4">
      <div className="flex items-center justify-between gap-3 text-muted">
        <p className="text-sm">{label}</p>
        {icon}
      </div>
      <p className="mt-2 text-xl sm:text-2xl font-semibold leading-tight tabular-nums wrap-anywhere">{value}</p>
    </div>
  );
}

export function ListRow({
  title,
  description,
  leading,
  trailing,
  className,
  stack = false,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  className?: string;
  /** มือถือ: ย้าย trailing ลงบรรทัดใหม่เต็มความกว้าง ไม่ให้บีบข้อความ */
  stack?: boolean;
}) {
  return (
    <div className={classes("flex min-h-16 items-center gap-3 px-4 py-3", stack && "max-sm:flex-wrap", className)}>
      {leading && <div className="shrink-0">{leading}</div>}
      <div className={classes("min-w-0 flex-1", stack && "max-sm:basis-[calc(100%-4rem)]")}>
        <div className="font-medium">{title}</div>
        {description && <div className="mt-0.5 text-sm text-muted">{description}</div>}
      </div>
      {trailing && <div className={classes("shrink-0", stack && "max-sm:flex max-sm:basis-full max-sm:justify-end")}>{trailing}</div>}
    </div>
  );
}

/** ปิดแผงที่กรอกค้างไว้ต้องถามก่อน · คืนคำสั่งขอปิดและแถบถาม */
function useGuardedClose(onClose: () => void, guard: boolean) {
  const [asking, setAsking] = useState(false);
  const dirtyRef = useRef(false);
  const requestClose = () => {
    // ถามค้างอยู่แล้ว การแตะพื้นหลังหรือ Esc ซ้ำต้องไม่ทิ้งข้อมูล
    if (guard && dirtyRef.current) setAsking(true);
    else onClose();
  };
  const discard = () => {
    setAsking(false);
    onClose();
  };
  const bar = asking && (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-(--status-amber-bg) py-2 pl-5 pr-3 text-sm text-(--status-amber-fg)">
      <p className="font-semibold">ยังไม่ได้บันทึก ปิดแล้วข้อมูลที่กรอกจะหายไป</p>
      <span className="ml-auto flex gap-2">
        <Button type="button" variant="ghost" onClick={discard}>ปิดโดยไม่บันทึก</Button>
        <Button type="button" variant="secondary" onClick={() => setAsking(false)}>กรอกต่อ</Button>
      </span>
    </div>
  );
  return { requestClose, bar, onInput: () => { dirtyRef.current = true; } };
}

type LayerProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  /** ฟอร์ม: ถามก่อนปิดเมื่อมีการกรอกค้างไว้ */
  guard?: boolean;
  /** ปุ่มเพิ่มข้างปุ่มปิด */
  tools?: React.ReactNode;
  /** หัวเป็นแค่บริบท ชื่อเรื่องจริงอยู่ในเนื้อหา */
  quietTitle?: boolean;
  children: React.ReactNode;
};

function LayerHeader({ title, tools, quietTitle, onClose }: { title: string; quietTitle?: boolean; tools?: React.ReactNode; onClose: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5 pl-5 pr-2 max-sm:pt-0">
      <h2 className={`min-w-0 truncate ${quietTitle ? "text-sm text-muted" : "text-base font-semibold sm:text-lg"}`}>{title}</h2>
      <span className="flex shrink-0 items-center">
        {tools}
        <button
          type="button"
          onClick={onClose}
          aria-label="ปิด"
          className="flex size-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-card-hover hover:text-foreground active:bg-surface-raised"
        >
          <X size={20} aria-hidden />
        </button>
      </span>
    </div>
  );
}

/** หน้าต่างกลางจอ · มือถือเป็นแผ่นเลื่อนขึ้นจากล่าง มีขีดจับลากปิดได้ */
export function Modal({ open, ...props }: LayerProps & { size?: "md" | "lg" | "xl" }) {
  return open ? <ModalLayer {...props} /> : null;
}

function ModalLayer({ onClose, title, guard = false, size = "md", tools, children }: Omit<LayerProps, "open"> & { size?: "md" | "lg" | "xl" }) {
  const layerRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const { requestClose, bar, onInput } = useGuardedClose(onClose, guard);
  useDialogFocus(true, requestClose, dialogRef);
  useExitMotion(layerRef);
  const drag = useDragToClose(dialogRef, requestClose);

  return (
    <div ref={layerRef} className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="layer-shade absolute inset-0 bg-(--shade)" onClick={requestClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onInput={onInput}
        className={`layer-sheet relative flex max-h-[min(92dvh,calc(100dvh-var(--keyboard,0px)-1rem))] w-full flex-col overflow-clip rounded-t-3xl bg-card shadow-(--shadow-float) max-sm:mb-(--keyboard) sm:max-h-[88dvh] sm:rounded-2xl ${{ md: "sm:max-w-lg", lg: "sm:max-w-3xl", xl: "sm:max-w-5xl" }[size]}`}
      >
        <div {...drag} className="shrink-0 touch-none border-b border-border bg-card sm:touch-auto">
          <span aria-hidden className="mx-auto mt-2 block h-1 w-9 rounded-full bg-(--stage-track) sm:hidden" />
          <LayerHeader title={title} tools={tools} onClose={requestClose} />
        </div>
        {bar}
        <div data-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain"><div className="sheet-body">{children}</div></div>
      </div>
    </div>
  );
}

const FIELD = "w-full min-h-11 rounded-lg border border-control bg-card text-base transition-colors placeholder:text-muted hover:border-muted focus-visible:border-accent focus-visible:-outline-offset-1 disabled:cursor-not-allowed disabled:border-border disabled:bg-surface-soft disabled:text-muted lg:min-h-10 lg:text-sm";
const LABEL = "block text-sm font-medium text-foreground";

const THAI_DATE = new Intl.DateTimeFormat("th-TH", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function Input({
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className={LABEL}>{label}</label>
      )}
      {props.type === "date" ? (
        <DateInput {...props} id={id} />
      ) : (
        <input {...props} id={id} className={classes(FIELD, "px-3 py-2", props.className)} />
      )}
    </div>
  );
}

/** วันที่แสดงแบบไทย ตอนพิมพ์หรือเลือกยังใช้ช่องวันที่ของเครื่อง */
function DateInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const value = typeof props.value === "string" ? props.value : "";
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : null;
  return (
    <div className="date-field relative">
      <input
        {...props}
        className={classes(FIELD, "px-3 py-2", props.className)}
        onClick={(event) => {
          props.onClick?.(event);
          try { event.currentTarget.showPicker(); } catch { /* เบราว์เซอร์ไม่ให้เปิดปฏิทินเอง ยังพิมพ์ได้ */ }
        }}
      />
      <span aria-hidden className={`date-text pointer-events-none absolute inset-y-0 left-3 flex items-center text-base lg:text-sm ${date ? "" : "text-muted"}`}>
        {date ? THAI_DATE.format(date) : "เลือกวันที่"}
      </span>
      <CalendarDays size={18} aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted" />
    </div>
  );
}

export function Select({
  label,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className={LABEL}>{label}</label>
      )}
      <div className="relative">
        <select
          {...props}
          id={id}
          className={classes(FIELD, "appearance-none py-2 pl-3 pr-10", props.className)}
        >
          {children}
        </select>
        <ChevronDown
          size={18}
          aria-hidden="true"
          className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted"
        />
      </div>
    </div>
  );
}

export function Textarea({
  label,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={id} className={LABEL}>{label}</label>
      )}
      <textarea
        {...props}
        id={id}
        className={classes(FIELD, "min-h-24 resize-y px-3 py-2 lg:min-h-24", props.className)}
      />
    </div>
  );
}

const BUTTON = {
  primary: "bg-accent hover:bg-accent-dim text-on-accent font-semibold",
  secondary: "bg-card hover:bg-card-hover border border-control text-foreground font-medium",
  danger: "bg-(--status-red-bg) text-(--status-red-fg) font-semibold border border-(--status-red-fg)/40 hover:border-(--status-red-fg)",
  ghost: "font-medium text-accent hover:bg-accent-soft",
};

/** หน้าตาปุ่ม สำหรับลิงก์ที่ทำหน้าที่เหมือนปุ่ม */
export function buttonClass(variant: keyof typeof BUTTON = "primary", className = "") {
  return `inline-flex min-h-11 touch-manipulation items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 lg:min-h-10 ${BUTTON[variant]} ${className}`;
}

export function Button({
  variant = "primary",
  loading,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof BUTTON; loading?: boolean }) {
  return (
    <button {...props} disabled={loading || props.disabled} className={buttonClass(variant, props.className)}>
      {loading && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}

/** แผงรายละเอียดด้านขวา · มือถือเต็มจอ */
export function Drawer({ open, ...props }: LayerProps & { footer?: React.ReactNode }) {
  return open ? <DrawerLayer {...props} /> : null;
}

function DrawerLayer({ onClose, title, quietTitle, guard = false, tools, footer, children }: Omit<LayerProps, "open"> & { footer?: React.ReactNode }) {
  const layerRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const { requestClose, bar, onInput } = useGuardedClose(onClose, guard);
  useDialogFocus(true, requestClose, dialogRef);
  useExitMotion(layerRef);

  return (
    <div ref={layerRef} className="fixed inset-0 z-50 flex justify-end">
      <div className="layer-shade absolute inset-0 bg-(--shade)" onClick={requestClose} />
      <aside
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onInput={onInput}
        className="layer-panel relative flex h-dvh w-full flex-col bg-card pt-safe shadow-(--shadow-float) sm:max-w-[35rem]"
      >
        <div className="shrink-0 border-b border-border py-0.5"><LayerHeader quietTitle={quietTitle} title={title} tools={tools} onClose={requestClose} /></div>
        {bar}
        <div data-scroll className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">{children}</div>
        {footer ? <div className="shrink-0 border-t border-border bg-card px-5 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px)+var(--keyboard,0px))]">{footer}</div> : <div className="pb-safe" />}
      </aside>
    </div>
  );
}
