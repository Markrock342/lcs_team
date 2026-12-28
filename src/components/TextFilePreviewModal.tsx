"use client";

import { useEffect, useRef, useState } from "react";
import { Download, ExternalLink, Loader2, X } from "lucide-react";
import { downloadFile } from "@/lib/upload";
import { useDialogFocus } from "@/components/ui";

type Props = {
  open: boolean;
  onClose: () => void;
  fileUrl: string;
  fileName: string;
};

export function TextFilePreviewModal({
  open,
  onClose,
  fileUrl,
  fileName,
}: Props) {
  const [preview, setPreview] = useState<{
    fileUrl: string;
    content: string;
    error: string;
  } | null>(null);
  const [downloading, setDownloading] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(open, onClose, dialogRef);
  const currentPreview = preview?.fileUrl === fileUrl ? preview : null;
  const loading = Boolean(open && fileUrl && !currentPreview);
  const content = currentPreview?.content ?? "";
  const error = currentPreview?.error ?? "";

  useEffect(() => {
    if (!open || !fileUrl) return;
    let cancelled = false;

    fetch(fileUrl)
      .then((res) => {
        if (!res.ok) throw new Error(`โหลดไม่สำเร็จ (${res.status})`);
        return res.arrayBuffer();
      })
      .then((buf) => {
        // บังคับ decode เป็น UTF-8 เสมอ — ไฟล์เก่าที่ไม่มี charset ก็อ่านไทยได้
        const text = new TextDecoder("utf-8").decode(buf);
        if (!cancelled) setPreview({ fileUrl, content: text, error: "" });
      })
      .catch((e) => {
        if (!cancelled) {
          setPreview({
            fileUrl,
            content: "",
            error: e.message || "โหลดไฟล์ไม่สำเร็จ",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [open, fileUrl]);

  if (!open) return null;

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={fileName}
      tabIndex={-1}
      className="fixed inset-0 z-50 bg-(--shade) flex flex-col p-4 sm:p-6"
      onClick={onClose}
    >
      <div
        className="mx-auto w-full max-w-3xl flex flex-col max-h-full bg-card border border-border rounded-2xl overflow-hidden shadow-(--shadow-float)"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border shrink-0">
          <p className="flex-1 font-medium text-sm truncate">{fileName}</p>
          <button
            type="button"
            disabled={downloading}
            onClick={async () => {
              setDownloading(true);
              try {
                await downloadFile(fileUrl, fileName);
              } catch {
                setPreview((current) => ({
                  fileUrl,
                  content: current?.fileUrl === fileUrl ? current.content : "",
                  error: "ดาวน์โหลดไม่สำเร็จ",
                }));
              } finally {
                setDownloading(false);
              }
            }}
            className="p-2 rounded-lg text-muted hover:text-accent hover:bg-card-hover disabled:opacity-50"
            title="ดาวน์โหลด"
            aria-label="ดาวน์โหลดไฟล์"
          >
            {downloading ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Download size={16} />
            )}
          </button>
          <a
            href={fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="p-2 rounded-lg text-muted hover:text-accent hover:bg-card-hover"
            title="เปิดในแท็บใหม่"
            aria-label="เปิดในแท็บใหม่"
          >
            <ExternalLink size={16} />
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิด"
            className="p-2 rounded-lg text-muted hover:text-foreground hover:bg-card-hover"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6">
          {loading && (
            <div className="flex justify-center py-16">
              <Loader2 size={24} className="animate-spin text-accent" />
            </div>
          )}
          {error && (
            <p className="text-sm text-(--status-red-fg) text-center py-8">{error}</p>
          )}
          {!loading && !error && (
            <pre className="whitespace-pre-wrap wrap-break-word text-sm leading-relaxed text-foreground font-mono">
              {content}
            </pre>
          )}
        </div>
      </div>
    </div>
  );
}
