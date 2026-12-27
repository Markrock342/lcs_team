import { Suspense } from "react";
import { CodeView } from "@/components/code/CodeView";
import { PageSkeleton } from "@/components/Skeleton";

export default function CodePage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <CodeView />
    </Suspense>
  );
}
