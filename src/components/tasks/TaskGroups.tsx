import { AlertTriangle } from "lucide-react";
import { DUE_GROUP_LABELS, groupByDue, type TaskGroupRow } from "@/lib/tasks/rules";
import type { Task } from "@/lib/types";
import { TaskRow, TaskSheet, type RowActions } from "./TaskRow";

/** รายการงานแบ่งตามกำหนดส่ง ในแผ่นเดียว */
export function TaskGroups({ rows, subtasks, titles, openSubtasks, className, ...actions }: RowActions & {
  rows: TaskGroupRow[];
  /** งานย่อยทั้งหมดของแต่ละงานหลัก */
  subtasks: Map<string, Task[]>;
  titles: Map<string, string>;
  openSubtasks?: boolean;
  className?: string;
}) {
  return (
    <TaskSheet head mine={actions.mine} inProject={actions.inProject} className={className}>
      {groupByDue(rows, actions.today).map((group) => (
        <section key={group.key} aria-labelledby={`due-${group.key}`} className="border-border not-last:border-b">
          <h2 id={`due-${group.key}`} className={`flex h-9 items-center gap-2 border-b border-border px-4 font-semibold ${group.key === "overdue" ? "bg-(--status-red-bg) text-(--status-red-fg)" : "bg-surface-soft"}`}>
            {group.key === "overdue" && <AlertTriangle size={15} aria-hidden />}
            {DUE_GROUP_LABELS[group.key]} <span className="font-normal tabular-nums">{group.rows.length}</span>
          </h2>
          <ul className="divide-y divide-border">
            {group.rows.map((row) => (
              <TaskRow
                key={row.task.id}
                task={row.task}
                subtasks={row.subtasks}
                allSubtasks={subtasks.get(row.task.id)}
                openSubtasks={openSubtasks}
                parentTitle={row.task.parent_id ? titles.get(row.task.parent_id) : undefined}
                {...actions}
              />
            ))}
          </ul>
        </section>
      ))}
    </TaskSheet>
  );
}
