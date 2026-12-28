import type { PortalComment, PortalTaskFeedback } from "@/lib/extras-types";

type Source = { portalComments: PortalComment[]; portalFeedback: (PortalTaskFeedback & { task_title: string | null })[] };

/** รวมความเห็นทั่วไปกับความเห็นในงานของลูกค้า ใหม่สุดก่อน */
export function projectMessages(data: Source) {
  return [
    ...data.portalComments.map((item, index) => ({ key: `c${index}`, at: item.created_at, author: item.author_name, text: item.content as string | null, kind: "comment" as const, task: null as { id: string; title: string } | null })),
    ...data.portalFeedback.map((item, index) => ({ key: `f${index}`, at: item.created_at, author: item.author_name, text: item.comment, kind: item.status, task: { id: item.task_id, title: item.task_title ?? "งาน" } })),
  ].sort((a, b) => b.at.localeCompare(a.at));
}
