"use client";

import { useRef, useState } from "react";
import { FileText, Download, Loader2, Paperclip, Trash2 } from "lucide-react";
import { neonRequest } from "@/lib/neon/client";
import { isImageFile, isTextPreviewFile, downloadFile } from "@/lib/upload";
import { useData } from "@/lib/data/use-data";
import { attachToTask, toPending } from "@/lib/tasks/files";
import { Skeleton } from "@/components/Skeleton";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { useRole } from "@/components/RoleProvider";
import { ChatImageViewer } from "@/components/ChatImageViewer";
import { TextFilePreviewModal } from "@/components/TextFilePreviewModal";
import type { TaskAttachment } from "@/lib/types";

type Props = {
  taskId: string;
  title?: string;
  /** ดูอย่างเดียว เช่น ไฟล์ของงานหลักในแผงงานย่อย */
  readOnly?: boolean;
  compact?: boolean;
};

function formatSize(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function TaskAttachments({ taskId, title = "ไฟล์แนบ", readOnly = false, compact }: Props) {
  const { can } = useRole();
  const { confirm } = useActionFeedback();
  const canEdit = can("manage_tasks") && !readOnly;
  const { data, error: loadError, loading } = useData<{ attachments: TaskAttachment[] }>(
    `/api/neon/task-attachments?taskId=${encodeURIComponent(taskId)}`,
  );
  const items = data?.attachments ?? [];
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<TaskAttachment | null>(null);
  const [textPreview, setTextPreview] = useState<{
    url: string;
    name: string;
  } | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function handleFiles(files: Iterable<File>) {
    const list = toPending(files);
    if (!list.length) return;
    setError("");
    setUploading(true);
    const results = await Promise.all(list.map((item) => attachToTask(taskId, item)));
    const failed = results.filter((result) => !result.attachment);
    if (failed.length) setError(`แนบไม่สำเร็จ ${failed.length} ไฟล์: ${failed[0].item.error}`);
    setUploading(false);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function removeItem(att: TaskAttachment) {
    const ok = await confirm({
      title: "ลบไฟล์แนบ",
      message: `ลบ "${att.file_name}" ออกจากงานนี้ กู้คืนไม่ได้`,
      confirmLabel: "ลบไฟล์แนบ",
      danger: true,
    });
    if (!ok) return;
    setError("");
    try {
      await neonRequest("/api/neon/task-attachments", { method: "DELETE", body: JSON.stringify({ id: att.id }) });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "ลบไฟล์แนบไม่สำเร็จ");
    }
  }

  function onPaste(e: React.ClipboardEvent) {
    if (!canEdit) return;
    const files = Array.from(e.clipboardData?.items ?? [])
      .filter((i) => i.kind === "file")
      .map((i) => i.getAsFile())
      .filter((f): f is File => !!f);
    if (files.length) {
      e.preventDefault();
      handleFiles(files);
    }
  }

  async function handleDownload(att: TaskAttachment) {
    setDownloadingId(att.id);
    try {
      await downloadFile(att.file_url, att.file_name);
    } catch {
      setError("ดาวน์โหลดไม่สำเร็จ");
    } finally {
      setDownloadingId(null);
    }
  }

  if (loading) return <Skeleton className="h-11 w-full" />;
  if (readOnly && !items.length) return null;

  return (
    <div className="space-y-2" onPaste={onPaste}>
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-muted flex items-center gap-1.5">
          <Paperclip size={14} /> {title}{items.length > 0 ? ` (${items.length})` : ""}
        </p>
        {canEdit && (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className="min-h-11 px-2 text-sm text-accent hover:text-accent-dim font-medium flex items-center gap-1 disabled:opacity-50 touch-manipulation"
          >
            {uploading ? (
              <Loader2 size={13} className="animate-spin" />
            ) : (
              <Paperclip size={13} />
            )}
            แนบไฟล์
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => e.target.files && handleFiles(e.target.files)}
      />

      {loadError && <p role="alert" className="text-sm text-(--status-red-fg)">{loadError.message}</p>}
      {error && <p role="alert" className="text-sm text-(--status-red-fg)">{error}</p>}

      {items.length > 0 && (
        <div className={compact ? "flex flex-wrap gap-2" : "space-y-1"}>
          {items.map((att) => {
            const image = isImageFile(att.file_type);
            const textFile = isTextPreviewFile(att.file_name, att.file_type);
            return (
              <div
                key={att.id}
                className="group flex items-center gap-2 p-1.5 pr-2 rounded-lg bg-background border border-border max-w-full"
              >
                {image ? (
                  <button
                    type="button"
                    onClick={() => setPreview(att)}
                    className="shrink-0"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={att.file_url}
                      alt={att.file_name}
                      className="w-9 h-9 rounded object-cover"
                    />
                  </button>
                ) : textFile ? (
                  <button
                    type="button"
                    onClick={() =>
                      setTextPreview({ url: att.file_url, name: att.file_name })
                    }
                    className="w-9 h-9 rounded bg-accent-soft flex items-center justify-center shrink-0 hover:bg-accent-soft"
                  >
                    <FileText size={16} className="text-accent" />
                  </button>
                ) : (
                  <a
                    href={att.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-9 h-9 rounded bg-accent-soft flex items-center justify-center shrink-0"
                  >
                    <FileText size={16} className="text-accent" />
                  </a>
                )}
                {textFile ? (
                  <button
                    type="button"
                    onClick={() =>
                      setTextPreview({ url: att.file_url, name: att.file_name })
                    }
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="text-sm truncate max-w-44 hover:text-accent">
                      {att.file_name}
                    </p>
                    {att.file_size ? (
                      <p className="text-xs text-muted">
                        {formatSize(att.file_size)}
                      </p>
                    ) : null}
                  </button>
                ) : (
                  <a
                    href={att.file_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-w-0 flex-1"
                  >
                    <p className="text-sm truncate max-w-44 hover:text-accent">
                      {att.file_name}
                    </p>
                    {att.file_size ? (
                      <p className="text-xs text-muted">
                        {formatSize(att.file_size)}
                      </p>
                    ) : null}
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => handleDownload(att)}
                  disabled={downloadingId === att.id}
                  className="flex size-11 items-center justify-center rounded-xl text-muted hover:text-accent touch-manipulation shrink-0 disabled:opacity-50"
                  title="ดาวน์โหลด"
                  aria-label={`ดาวน์โหลด ${att.file_name}`}
                >
                  {downloadingId === att.id ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Download size={16} />
                  )}
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => void removeItem(att)}
                    aria-label={`ลบไฟล์แนบ ${att.file_name}`}
                    className="flex size-11 items-center justify-center rounded-xl text-muted hover:text-(--status-red-fg) sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 touch-manipulation shrink-0"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {preview && <ChatImageViewer src={preview.file_url} name={preview.file_name} onClose={() => setPreview(null)} />}

      <TextFilePreviewModal
        open={!!textPreview}
        onClose={() => setTextPreview(null)}
        fileUrl={textPreview?.url ?? ""}
        fileName={textPreview?.name ?? ""}
      />
    </div>
  );
}
