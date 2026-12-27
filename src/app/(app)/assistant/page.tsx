import { Suspense } from "react";
import { AssistantView } from "@/components/assistant/AssistantView";
import { ListSkeleton } from "@/components/Skeleton";

export default function AssistantPage() {
  return (
    <Suspense fallback={<div className="ticket-card flex-1 p-4"><ListSkeleton rows={6} label="กำลังเปิดผู้ช่วย" /></div>}>
      <AssistantView />
    </Suspense>
  );
}
