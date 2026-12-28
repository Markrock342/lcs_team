import { TASK_COLUMNS, TASK_STATUS_LABELS } from "@/lib/constants";
import type { TaskStatus } from "@/lib/types";

const COLORS = ["var(--stage-todo)", "var(--stage-doing)", "var(--stage-review)", "var(--stage-done)"];
const GAP = 14;
const ARC = 90 - GAP;

export function stageIndex(status: TaskStatus) {
  return Math.max(0, TASK_COLUMNS.findIndex((column) => column.statuses.includes(status)));
}

/** วงขั้นงาน 4 ช่วง: เติมตามขั้นที่ถึงแล้ว จำนวนช่วงบอกขั้นได้แม้แยกสีไม่ออก */
export function StageRing({ status, size = 20, className = "" }: { status: TaskStatus; size?: number; className?: string }) {
  const at = stageIndex(status);
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden className={`shrink-0 ${className}`}>
      {COLORS.map((_, index) => (
        <circle
          key={index}
          cx="10"
          cy="10"
          r="7.75"
          pathLength="360"
          strokeWidth="3"
          strokeDasharray={`${ARC} ${360 - ARC}`}
          transform={`rotate(${index * 90 - 90 + GAP / 2} 10 10)`}
          className="stage-segment"
          style={{ stroke: index <= at ? COLORS[at] : "var(--stage-track)", transitionDelay: `${index * 30}ms` }}
        />
      ))}
      {at === 3 && <path d="M6.9 10.2l2.2 2.2 4-4.4" stroke={COLORS[3]} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className="check-pop origin-center" />}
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
