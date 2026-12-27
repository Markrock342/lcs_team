import { Suspense } from "react";
import { ProjectView } from "@/components/projects/ProjectView";
import { PageSkeleton } from "@/components/Skeleton";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Suspense fallback={<PageSkeleton />}>
      <ProjectView key={id} id={id} />
    </Suspense>
  );
}
