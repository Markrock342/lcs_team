import { Logo } from "@/components/Logo";
import { StageRing } from "@/components/StageRing";
import { TASK_COLUMNS } from "@/lib/constants";

/** หน้าก่อนเข้าระบบ: แผงกรมบอกว่าอยู่ที่ไหน อีกฝั่งคือเรื่องที่ต้องทำ */
export function EntryFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr] bg-card lg:grid-cols-[minmax(22rem,5fr)_7fr] lg:grid-rows-1">
      <div className="on-rail flex items-center gap-3 bg-rail px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] text-rail-fg lg:flex-col lg:items-start lg:justify-between lg:p-12">
        <div className="flex items-center gap-3">
          <Logo size="sm" />
          <p className="text-lg font-semibold">LCS Team</p>
        </div>
        <div className="w-full max-w-md max-lg:hidden">
          <p className="text-3xl font-semibold leading-snug">รู้ว่างานอยู่ขั้นไหน<br />และต้องทำอะไรต่อ</p>
          <ol className="mt-12 grid grid-cols-4">
            {TASK_COLUMNS.map((column, index) => (
              <li key={column.key} className="relative">
                {index < TASK_COLUMNS.length - 1 && <span aria-hidden className="absolute left-12 right-2 top-5 h-0.5 -translate-y-1/2 bg-rail-hover" />}
                <StageRing status={column.statuses[0]} size={40} onNavy />
                <span className="mt-3 block text-sm text-rail-muted">{column.label}</span>
              </li>
            ))}
          </ol>
        </div>
        <p className="text-sm text-rail-muted max-lg:hidden">Limit Code Studio</p>
      </div>
      <main className="flex items-center justify-center px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom,0px))]">{children}</main>
    </div>
  );
}
