import { Suspense } from "react";
import { PageSkeleton } from "@/components/Skeleton";
import { TasksView } from "@/components/tasks/TasksView";

export default function TasksPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TasksView />
    </Suspense>
  );
}
