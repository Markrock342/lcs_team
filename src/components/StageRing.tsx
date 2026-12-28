import { TASK_COLUMNS, TASK_STATUS_LABELS } from "@/lib/constants";
import type { TaskStatus } from "@/lib/types";

const COLORS = ["var(--stage-todo)", "var(--stage-doing)", "var(--stage-review)", "var(--stage-done)"];
/** ส่วนที่เติมในวงของแต่ละขั้น */
const FILL = [0, 50, 75, 100];

export function stageIndex(status: TaskStatus) {
  return Math.max(0, TASK_COLUMNS.findIndex((column) => column.statuses.includes(status)));
}

/** วงขั้นงาน: วงว่าง → ครึ่ง → สามในสี่ → เต็มและติ๊ก รูปทรงบอกขั้นได้แม้แยกสีไม่ออก */
export function StageRing({ status, size = 20, onNavy = false, className = "" }: { status: TaskStatus; size?: number; onNavy?: boolean; className?: string }) {
  const at = stageIndex(status);
  const color = onNavy ? "var(--badge)" : COLORS[at];
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden className={`stage-ring shrink-0 ${className}`}>
      <circle cx="10" cy="10" r="8" strokeWidth="2" style={{ stroke: color, fill: at === 3 ? color : "transparent" }} />
      {at < 3 && <circle cx="10" cy="10" r="2.6" pathLength="100" strokeWidth="5.2" transform="rotate(-90 10 10)" className="stage-fill" style={{ stroke: color, strokeDasharray: `${FILL[at]} 100` }} />}
      {at === 3 && <path d="M6.5 10.3l2.4 2.4 4.6-5" stroke={onNavy ? "var(--rail)" : "var(--card)"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="check-pop origin-center" />}
    </svg>
  );
}

/** วงพร้อมคำ ใช้แทนป้ายสถานะงานทุกที่ */
export function StageLabel({ status, size = 18, className = "" }: { status: TaskStatus; size?: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap ${className}`}>
      <StageRing status={status} size={size} />
      {TASK_STATUS_LABELS[status]}
    </span>
  );
}

export type StageCounts = [todo: number, doing: number, review: number, done: number];

export function countStages(tasks: { status: TaskStatus }[]): StageCounts {
  const counts: StageCounts = [0, 0, 0, 0];
  for (const task of tasks) counts[stageIndex(task.status)] += 1;
  return counts;
}

/** แถบสัดส่วนขั้นงานของงานหลายชิ้น เรียงจากเสร็จไปต้องทำ */
export function StageBar({ counts, className = "" }: { counts: StageCounts; className?: string }) {
  const total = counts.reduce((sum, count) => sum + count, 0);
  const text = total ? TASK_COLUMNS.map((column, index) => `${column.label} ${counts[index]}`).join(" ") : "ยังไม่มีงาน";
  return (
    <span role="img" aria-label={text} title={text} className={`flex h-2 w-full gap-0.5 overflow-hidden rounded-full ${total ? "" : "bg-(--stage-track)"} ${className}`}>
      {total > 0 && [3, 2, 1, 0].filter((index) => counts[index] > 0).map((index) => (
        <span key={index} className="h-full min-w-1.5" style={{ flexGrow: counts[index], background: index === 0 ? "var(--stage-track)" : COLORS[index] }} />
      ))}
    </span>
  );
}
