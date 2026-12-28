import { formatBaht } from "@/lib/money";

/** ยอดของแต่ละกลุ่มเทียบกับกลุ่มที่มากที่สุด ตัวเลขอยู่ข้างชื่อเสมอ */
export function ShareBars({ rows }: { rows: { name: string; total: number; note?: string; late?: boolean }[] }) {
  const top = Math.max(...rows.map((row) => row.total), 0);
  return (
    <ul className="space-y-3 p-4">
      {rows.map(({ name, total, note, late }) => (
        <li key={name}>
          <p className="flex items-baseline justify-between gap-3 text-sm"><span className="min-w-0 truncate">{name}{note && <span className="text-muted"> {note}</span>}</span><span className={`shrink-0 tabular-nums ${total ? "font-medium" : "text-muted"}`}>{formatBaht(total)}</span></p>
          <span aria-hidden className="mt-1 block h-2 rounded-r bg-surface-raised"><span className={`block h-full rounded-r ${late ? "bg-(--status-red-fg)" : "bg-(--money-out)"}`} style={{ width: `${top ? (total / top) * 100 : 0}%` }} /></span>
        </li>
      ))}
    </ul>
  );
}
