import { Suspense } from "react";
import { ChatView } from "@/components/chat/ChatView";
import { ListSkeleton } from "@/components/Skeleton";

export default function ChatPage() {
  return <Suspense fallback={<div className="ticket-card flex-1 p-4"><ListSkeleton rows={7} label="กำลังเปิดแชท" /></div>}><ChatView /></Suspense>;
}
