/** โครงหน้าระหว่างรอข้อมูล — ขนาดใกล้ของจริงเพื่อไม่ให้หน้าจอกระโดด */
export function Skeleton({ className = "" }: { className?: string }) {
  return <span aria-hidden className={`skeleton block rounded-xl ${className}`} />;
}

export function ListSkeleton({ rows = 5, label = "กำลังโหลด" }: { rows?: number; label?: string }) {
  return (
    <div className="space-y-2.5" role="status" aria-live="polite">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3">
          <Skeleton className="h-9 w-9 shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="h-8 w-20 shrink-0 max-sm:hidden" />
        </div>
      ))}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div>
      <div className="flex min-h-14 items-center justify-between gap-4 border-b border-border bg-card px-4 lg:px-6 2xl:px-8">
        <Skeleton className="h-7 w-40" />
        <Skeleton className="h-10 w-28 max-lg:hidden" />
      </div>
      <div className="p-4 lg:p-6 2xl:px-8"><ListSkeleton rows={6} /></div>
    </div>
  );
}
