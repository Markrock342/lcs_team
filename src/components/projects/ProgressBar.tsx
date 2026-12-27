export function ProgressBar({ percent }: { percent: number }) {
  return (
    <span className="block h-2 overflow-hidden rounded-full bg-surface-soft" aria-hidden>
      <span className={`block h-full rounded-full transition-[width] ${percent === 100 ? "bg-(--status-green-fg)" : "bg-accent"}`} style={{ width: `${percent}%` }} />
    </span>
  );
}
