"use client";

import { useEffect, useState } from "react";
import { getPushBlockers, hasPushSubscription, sendTestPush, subscribeToPush, unsubscribeFromPush } from "@/components/PWARegister";
import { FormError } from "@/components/form-ui";
import { Button } from "@/components/ui";
import { neonRequest } from "@/lib/neon/client";
import type { NotificationPrefs } from "@/lib/notifications";
import type { Profile } from "@/lib/types";
import { Panel, Setting } from "./parts";

const TOPICS: { key: keyof NotificationPrefs; label: string; note: string }[] = [
  { key: "notify_chat", label: "ข้อความแชท", note: "มีข้อความใหม่ในห้อง" },
  { key: "notify_mentions", label: "การกล่าวถึง", note: "มีคนพิมพ์ชื่อคุณ" },
  { key: "notify_tasks", label: "งานของฉัน", note: "ได้งานใหม่ หรือใกล้กำหนดส่ง" },
];

export function NotifySection({ profile, onChange }: { profile: Profile; onChange: (profile: Profile) => void }) {
  const [push, setPush] = useState(false);
  const [busy, setBusy] = useState<"push" | "test" | "topic" | null>(null);
  const [blockers, setBlockers] = useState<string[]>([]);
  const [error, setError] = useState("");
  const allowed = profile.push_enabled !== false;

  useEffect(() => {
    let live = true;
    void hasPushSubscription().then((on) => {
      if (!live) return;
      setPush(on && allowed);
      setBlockers(getPushBlockers());
    });
    return () => { live = false; };
  }, [allowed]);

  async function togglePush() {
    setBusy("push");
    setError("");
    try {
      if (push) {
        if (await unsubscribeFromPush()) setPush(false);
        else setError("ปิด Push ไม่สำเร็จ ลองอีกครั้ง");
      } else {
        const result = await subscribeToPush();
        if (result.ok) setPush(true);
        else setError(result.error);
      }
    } catch {
      setError("เชื่อมต่อบริการ Push ไม่สำเร็จ ลองอีกครั้ง");
    }
    setBusy(null);
    setBlockers(getPushBlockers());
  }

  async function test() {
    setBusy("test");
    setError("");
    try {
      const result = await sendTestPush();
      if (!result.ok) setError(result.error ?? "ทดสอบไม่สำเร็จ");
    } catch {
      setError("ทดสอบ Push ไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง");
    }
    setBusy(null);
  }

  async function saveTopic(key: keyof NotificationPrefs, value: boolean) {
    setBusy("topic");
    setError("");
    onChange({ ...profile, [key]: value });
    try {
      await neonRequest("/api/neon/profiles", { method: "PATCH", body: JSON.stringify({ data: { [key]: value } }) });
    } catch (cause) {
      onChange(profile);
      setError(cause instanceof Error ? cause.message : "บันทึกไม่สำเร็จ ลองอีกครั้ง");
    }
    setBusy(null);
  }

  return (
    <Panel title="การแจ้งเตือน" className="divide-y divide-border">
      {error && <div className="p-4"><FormError message={error} /></div>}
      <Setting title="แจ้งแม้ปิดแอป (Push)" note={push ? "เปิดอยู่บนอุปกรณ์นี้" : "ปิดอยู่บนอุปกรณ์นี้"}>
        {push && <Button variant="secondary" loading={busy === "test"} onClick={() => void test()}>ทดสอบ</Button>}
        <Button variant={push ? "secondary" : "primary"} loading={busy === "push"} onClick={() => void togglePush()}>{push ? "ปิด Push" : "เปิด Push"}</Button>
      </Setting>
      {blockers.length > 0 && <ul className="list-disc space-y-1 bg-(--status-amber-bg) py-3 pl-9 pr-4 text-sm text-(--status-amber-fg)">{blockers.map((text) => <li key={text}>{text}</li>)}</ul>}
      {TOPICS.map(({ key, label, note }) => {
        const on = profile[key] !== false;
        return (
          <Setting key={key} title={label} note={note}>
            <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={busy === "topic"} onClick={() => void saveTopic(key, !on)} className="flex h-11 w-13 items-center">
              <span className={`flex h-7 w-12 items-center rounded-full p-0.5 transition-colors ${on ? "bg-accent" : "bg-(--stage-todo)"}`}><span className={`size-6 rounded-full bg-card transition-transform ${on ? "translate-x-5" : ""}`} /></span>
            </button>
          </Setting>
        );
      })}
    </Panel>
  );
}
