import { Suspense } from "react";
import { PageSkeleton } from "@/components/Skeleton";
import { TodayView } from "@/components/today/TodayView";

export default function TodayPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <TodayView />
    </Suspense>
  );
}
