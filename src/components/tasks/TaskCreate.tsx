"use client";

import { useEffect, useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button, Input, Modal, Select, Textarea } from "@/components/ui";
import { ChoiceChips, FormActions, FormDisclosure, FormError } from "@/components/form-ui";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { TASK_PRIORITY_LABELS } from "@/lib/constants";
import { attachToTask, pastedFiles, toPending, type PendingFile } from "@/lib/tasks/files";
import { shiftDay, thaiDay } from "@/lib/thai-date";
import type { TaskPriority } from "@/lib/types";
import { FileDrop } from "./FileDrop";
import { PeopleChips } from "./PeopleChips";
import type { TasksApi } from "./use-tasks";

type Draft = {
  id: string;
  owner: string;
  title: string;
  people: string[];
  due: string;
  start: string;
  client: string;
  priority: TaskPriority;
  description: string;
  files: PendingFile[];
  /** งานถูกสร้างแล้ว เหลือแค่แนบไฟล์ */
  created: boolean;
};

/** ร่างที่ยังไม่ได้สร้าง ปิดหน้าต่างแล้วเปิดใหม่ยังอยู่ */
let saved: Draft | null = null;

const blank = (owner: string): Draft => ({ id: crypto.randomUUID(), owner, title: "", people: [], due: "", start: "", client: "", priority: "medium", description: "", files: [], created: false });

export function TaskCreate({ api, clientId, initial, onClose, onCreated }: {
  api: TasksApi;
  clientId?: string;
  /** ค่าตั้งต้นจากที่อื่น เช่น ข้อความแชท ไม่ปนกับร่างที่พิมพ์ค้างไว้ */
  initial?: Pick<Draft, "title" | "description">;
  onClose: () => void;
  onCreated?: (id: string, repeated: boolean) => void;
}) {
  const { toast } = useActionFeedback();
  const [draft, setDraft] = useState<Draft>(() => {
    if (initial) return { ...blank(api.userId), ...initial };
    const kept = saved?.owner === api.userId ? saved : null;
    return { ...(kept ?? blank(api.userId)), ...(clientId && !kept?.created && { client: clientId }) };
  });
  const [saving, setSaving] = useState(false);
  const { created } = draft;
  const [error, setError] = useState("");
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const set = (changes: Partial<Draft>) => setDraft((current) => ({ ...current, ...changes }));
  const today = thaiDay();
  const project = api.clients.find((client) => client.id === draft.client);
  const badDates = Boolean(draft.start && draft.due && draft.due < draft.start);

  useEffect(() => { if (!initial) saved = draft; }, [draft, initial]);

  function close() {
    if (saving) return;
    if (created && !initial) saved = null;
    onClose();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving || badDates) return;
    if (!draft.title.trim()) {
      setError("ใส่ชื่องานก่อน");
      titleRef.current?.focus();
      return;
    }
    setSaving(true);
    setError("");
    let repeated = false;
    try {
      // รหัสงานคงเดิมตลอดร่าง กดซ้ำหรือเน็ตหลุดจึงไม่ได้งานซ้ำ
      if (!created) {
        ({ repeated } = await api.create({
          id: draft.id,
          title: draft.title,
          description: draft.description,
          client_id: draft.client || null,
          priority: draft.priority,
          start_date: draft.start || null,
          due_date: draft.due || null,
          assignees: draft.people,
        }));
        set({ created: true });
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "สร้างงานไม่สำเร็จ ลองอีกครั้ง");
      setSaving(false);
      return;
    }
    const results = await Promise.all(draft.files.map((item) => attachToTask(draft.id, item)));
    const failed = results.filter((result) => !result.attachment).map((result) => result.item);
    setSaving(false);
    if (failed.length) {
      set({ files: failed });
      setError(`สร้างงานแล้ว แต่ยังแนบไฟล์ไม่ได้ ${failed.length} ไฟล์`);
      return;
    }
    if (!initial) saved = null;
    toast(repeated ? "งานนี้ถูกสร้างไว้แล้วจากครั้งก่อน ตรวจข้อมูลอีกครั้ง" : draft.people.length > 1 ? `สร้างงานและแบ่งให้ ${draft.people.length} คนแล้ว` : "สร้างงานแล้ว");
    onClose();
    onCreated?.(draft.id, repeated);
  }

  const dueChoices = [{ label: "วันนี้", day: today }, { label: "พรุ่งนี้", day: shiftDay(today, 1) }, { label: "อีก 7 วัน", day: shiftDay(today, 7) }];

  return (
    <Modal open onClose={close} title="สร้างงาน">
      <form
        noValidate
        onSubmit={submit}
        className="space-y-5"
        onPaste={(event) => {
          const files = pastedFiles(event.clipboardData);
          if (!files.length || saving) return;
          event.preventDefault();
          set({ files: [...draft.files, ...toPending(files)] });
        }}
      >
        <fieldset disabled={created || saving} className="min-w-0 space-y-5">
          <textarea
            ref={titleRef}
            aria-label="ชื่องาน"
            aria-invalid={error === "ใส่ชื่องานก่อน" || undefined}
            data-autofocus
            required
            rows={1}
            maxLength={500}
            value={draft.title}
            onChange={(event) => { setError(""); set({ title: event.target.value.replace(/\s*\n\s*/g, " ") }); }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }}
            placeholder="ต้องทำอะไร"
            className="field-sizing-content block w-full resize-none border-0 border-b border-control bg-transparent min-h-11 px-0 py-1.5 transition-[border-color,box-shadow] outline-none! focus-visible:border-accent focus-visible:shadow-[0_1px_0_var(--accent)] text-xl font-semibold leading-snug placeholder:font-normal placeholder:text-muted"
          />
          {clientId && project && <p className="text-sm text-muted">โปรเจกต์ {project.name}</p>}
          <PeopleChips
            label="ผู้รับผิดชอบ"
            people={api.people}
            me={api.userId}
            value={draft.people}
            onChange={(people) => set({ people })}
            hint={draft.people.length > 1 ? `แต่ละคนได้งานย่อยของตัวเอง รวม ${draft.people.length} งาน` : draft.people.length ? undefined : "ไม่เลือกก็ได้ งานจะรอคนมารับ"}
          />
          <div role="group" aria-label="กำหนดส่ง" className="space-y-1.5">
            <p className="text-sm font-medium">กำหนดส่ง</p>
            <div className="flex flex-wrap gap-2">
              {dueChoices.map((choice) => (
                <button
                  key={choice.label}
                  type="button"
                  aria-pressed={draft.due === choice.day}
                  onClick={() => set({ due: draft.due === choice.day ? "" : choice.day })}
                  className="min-h-11 touch-manipulation rounded-full border border-border px-3.5 text-sm font-medium transition-colors hover:bg-card-hover aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent lg:min-h-10"
                >
                  {choice.label}
                </button>
              ))}
              <div className="min-w-40 flex-1"><Input aria-label="เลือกกำหนดส่งเอง" type="date" value={draft.due} onChange={(event) => set({ due: event.target.value })} /></div>
            </div>
          </div>
          {!clientId && (
            <Select label="โปรเจกต์" value={draft.client} onChange={(event) => set({ client: event.target.value })}>
              <option value="">ไม่ระบุ</option>
              {api.clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
            </Select>
          )}
        </fieldset>

        <FileDrop files={draft.files} disabled={saving} onChange={(files) => set({ files })} />

        <fieldset disabled={created || saving} className="min-w-0">
          <FormDisclosure title="เพิ่มเติม" hint="รายละเอียด ความสำคัญ วันเริ่ม" icon={<SlidersHorizontal size={18} />} defaultOpen={Boolean(draft.description || draft.start)}>
            <Textarea label="รายละเอียด" rows={4} value={draft.description} onChange={(event) => set({ description: event.target.value })} />
            <ChoiceChips
              label="ความสำคัญ"
              value={draft.priority}
              onChange={(priority) => set({ priority })}
              options={(Object.keys(TASK_PRIORITY_LABELS) as TaskPriority[]).map((value) => ({ value, label: TASK_PRIORITY_LABELS[value] }))}
            />
            <Input label="วันเริ่ม" type="date" value={draft.start} onChange={(event) => set({ start: event.target.value })} />
          </FormDisclosure>
        </fieldset>

        <FormError message={badDates ? "กำหนดส่งต้องไม่อยู่ก่อนวันเริ่ม" : error} />
        <FormActions>
          {created && <Button type="button" variant="secondary" disabled={saving} onClick={close}>ปิดโดยไม่แนบ</Button>}
          <Button type="submit" loading={saving} disabled={badDates}>{created ? "แนบไฟล์อีกครั้ง" : "สร้างงาน"}</Button>
        </FormActions>
      </form>
    </Modal>
  );
}
