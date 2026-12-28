"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { Button } from "@/components/ui";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { exportToCSV } from "@/lib/activity";
import { askInstall, canInstall, onInstallChange } from "@/lib/install-prompt";
import { neonRequest } from "@/lib/neon/client";
import type { Client, Task } from "@/lib/types";
import { Panel, Setting } from "./parts";

/** ค่าของเครื่องนี้: ธีม ติดตั้งแอป และดาวน์โหลดข้อมูล */
export function DeviceSection({ canExport }: { canExport: boolean }) {
  const { theme, toggle } = useTheme();
  const { toast } = useActionFeedback();
  const [app, setApp] = useState<"unknown" | "installed" | "ios" | "browser">("unknown");
  const installable = useSyncExternalStore(onInstallChange, canInstall, () => false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    // รู้ได้เฉพาะบนเครื่องผู้ใช้ จึงตั้งหลังวาดครั้งแรก
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setApp(standalone ? "installed" : /iphone|ipad|ipod/i.test(navigator.userAgent) ? "ios" : "browser");
  }, []);

  async function exportAll() {
    setExporting(true);
    try {
      const [{ clients }, { tasks }] = await Promise.all([
        neonRequest<{ clients: Client[] }>("/api/neon/clients", { cache: "no-store" }),
        neonRequest<{ tasks: Task[] }>("/api/neon/tasks", { cache: "no-store" }),
      ]);
      exportToCSV("clients.csv", ["ชื่อ", "บริษัท", "สถานะ", "ประเภท"], clients.map((client) => [client.name, client.company ?? "", client.status, client.project_type]));
      // เว้นให้เบราว์เซอร์รับไฟล์แรกก่อน
      setTimeout(() => exportToCSV("tasks.csv", ["งาน", "ลูกค้า", "สถานะ", "เริ่ม", "ครบ"], tasks.map((task) => [task.title, task.client?.name ?? "", task.status, task.start_date ?? "", task.due_date ?? ""])), 500);
    } catch (cause) {
      toast(cause instanceof Error ? cause.message : "ส่งออกข้อมูลไม่สำเร็จ ลองอีกครั้ง");
    }
    setExporting(false);
  }

  const how = {
    unknown: "เพิ่มไว้บนหน้าจอโฮม",
    installed: "ติดตั้งบนเครื่องนี้แล้ว",
    ios: "เปิดด้วย Safari กดแชร์ แล้วเลือก Add to Home Screen",
    browser: installable ? "เปิดได้จากหน้าจอโฮมเหมือนแอป" : "Chrome หรือ Edge: เปิดเมนูของเบราว์เซอร์ แล้วเลือกติดตั้งแอป",
  }[app];
  return (
    <Panel title="ธีมและแอป" className="divide-y divide-border">
      <Setting title="ธีม" note={theme === "dark" ? "มืด" : "สว่าง"}><Button variant="secondary" onClick={toggle}>{theme === "dark" ? "ใช้ธีมสว่าง" : "ใช้ธีมมืด"}</Button></Setting>
      <Setting title="ติดตั้งแอป" note={how}>{installable && app !== "installed" && <Button variant="secondary" onClick={() => void askInstall()}>ติดตั้ง</Button>}</Setting>
      {canExport && <Setting title="ส่งออกข้อมูล" note="โปรเจกต์และงานเป็นไฟล์ CSV"><Button variant="secondary" loading={exporting} onClick={() => void exportAll()}><Download size={17} aria-hidden /> ส่งออก</Button></Setting>}
    </Panel>
  );
}
