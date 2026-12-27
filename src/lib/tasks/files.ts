import { neonRequest } from "@/lib/neon/client";
import { normalizeStoredFileType, uploadFile } from "@/lib/upload";
import type { TaskAttachment } from "@/lib/types";

/** ไฟล์หนึ่งไฟล์ที่กำลังจะแนบ จำ url ไว้เพื่อลองใหม่โดยไม่อัปโหลดซ้ำ */
export type PendingFile = { key: string; file: File; url?: string; error?: string };

const EXTENSIONS: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };

export function toPending(files: Iterable<File>): PendingFile[] {
  return [...files].map((file) => ({ key: crypto.randomUUID(), file }));
}

/** ไฟล์จากการวาง (Ctrl+V) */
export function pastedFiles(data: DataTransfer | null): File[] {
  return [...(data?.items ?? [])].filter((item) => item.kind === "file").map((item) => item.getAsFile()).filter((file): file is File => Boolean(file));
}

/** อัปโหลดแล้วผูกกับงาน คืน error เป็นข้อความเมื่อไม่สำเร็จ */
export async function attachToTask(taskId: string, item: PendingFile): Promise<{ attachment?: TaskAttachment; item: PendingFile }> {
  const { file } = item;
  let url = item.url;
  try {
    if (!url) {
      const uploaded = await uploadFile(file, "tasks");
      if (!uploaded.ok) return { item: { ...item, error: uploaded.error } };
      url = uploaded.url;
    }
    const { attachment } = await neonRequest<{ attachment: TaskAttachment }>("/api/neon/task-attachments", {
      method: "POST",
      body: JSON.stringify({
        task_id: taskId,
        file_url: url,
        file_name: file.name || `รูปที่วาง.${EXTENSIONS[file.type] ?? "png"}`,
        file_type: normalizeStoredFileType(file),
        file_size: file.size,
      }),
    });
    return { attachment, item: { ...item, url, error: undefined } };
  } catch (error) {
    return { item: { ...item, url, error: error instanceof Error ? error.message : "แนบไฟล์ไม่สำเร็จ" } };
  }
}
