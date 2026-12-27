import { Suspense } from "react";
import { PageSkeleton } from "@/components/Skeleton";
import { ScheduleView } from "@/components/schedule/ScheduleView";

export default function SchedulePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ScheduleView />
    </Suspense>
  );
}
