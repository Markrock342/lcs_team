"use client";

import { useRef, useState } from "react";
import { FileText, Paperclip, X } from "lucide-react";
import { toPending, type PendingFile } from "@/lib/tasks/files";

/** พื้นที่เลือกหรือลากไฟล์มาวาง พร้อมบอกไฟล์ที่แนบไม่สำเร็จ */
export function FileDrop({ files, onChange, disabled }: { files: PendingFile[]; onChange: (files: PendingFile[]) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const add = (list: FileList | null) => { if (list?.length) onChange([...files, ...toPending(list)]); };

  return (
    <div className="space-y-2">
      <input ref={input} type="file" multiple className="hidden" aria-label="เลือกไฟล์แนบ" onChange={(event) => { add(event.target.files); event.target.value = ""; }} />
      <button
        type="button"
        disabled={disabled}
        onClick={() => input.current?.click()}
        onDragOver={(event) => { event.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(event) => { event.preventDefault(); setOver(false); if (!disabled) add(event.dataTransfer.files); }}
        className={`flex min-h-11 w-full touch-manipulation items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-2 text-sm transition-colors ${
          over ? "border-accent bg-accent-soft text-accent" : "border-border text-muted hover:border-accent/60 hover:text-foreground"
        }`}
      >
        <Paperclip size={17} className="shrink-0" />
        {over ? "ปล่อยเพื่อแนบไฟล์" : <span>แนบไฟล์<span className="max-sm:hidden"> ลากมาวาง หรือวางรูปด้วย Ctrl+V</span></span>}
      </button>
      {files.length > 0 && (
        <ul className="space-y-1.5">
          {files.map((item) => (
            <li key={item.key} className="flex min-h-11 items-center gap-2 rounded-xl bg-surface-soft pl-3">
              <FileText size={16} className="shrink-0 text-muted" />
              <span className="min-w-0 flex-1 py-1.5">
                <span className="block truncate text-sm">{item.file.name || "รูปที่วาง"}</span>
                {item.error && <span className="block text-sm text-(--status-red-fg)">{item.error}</span>}
              </span>
              <button type="button" disabled={disabled} aria-label={`เอา ${item.file.name || "รูปที่วาง"} ออก`} onClick={() => onChange(files.filter((file) => file.key !== item.key))} className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted hover:text-foreground">
                <X size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
