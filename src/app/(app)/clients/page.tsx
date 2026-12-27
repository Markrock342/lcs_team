import { Suspense } from "react";
import { ProjectsView } from "@/components/projects/ProjectsView";
import { PageSkeleton } from "@/components/Skeleton";

export default function ProjectsPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProjectsView />
    </Suspense>
  );
}
