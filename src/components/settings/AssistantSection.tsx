"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Copy } from "lucide-react";
import { Button, buttonClass } from "@/components/ui";
import { WorkspaceBotSettings } from "@/components/WorkspaceBotSettings";
import { useActionFeedback } from "@/components/workspace/ActionFeedback";
import { Panel, Setting } from "./parts";

const quiet = () => () => {};

export function AssistantSection({ admin }: { admin: boolean }) {
  const { toast } = useActionFeedback();
  const endpoint = useSyncExternalStore(quiet, () => `${window.location.origin}/api/mcp`, () => "/api/mcp");
  const copy = () => void navigator.clipboard.writeText(endpoint).then(() => toast("คัดลอกแล้ว"), () => toast("คัดลอกไม่สำเร็จ"));
  return (
    <>
      <Panel title="ผู้ช่วย AI" className="divide-y divide-border">
        <Setting title="LCS Assistant" note="ถามคำถาม ร่างข้อความ และให้อ่านไฟล์โค้ดที่ส่งให้"><Link href="/assistant" className={buttonClass("secondary")}>เปิดผู้ช่วย</Link></Setting>
        <Setting title="ร่างข้อความขาย" note="ร่างอีเมลและสคริปต์โทรจากการ์ดในแผนกขาย ไม่ส่งแทนคุณ"><Link href="/sales?view=prospects" className={buttonClass("secondary")}>ไปแผนกขาย</Link></Setting>
      </Panel>
      <Panel title="เชื่อมกับ ChatGPT" description="ให้ ChatGPT อ่านงานและโค้ดตามสิทธิ์ของคุณ" className="space-y-3 p-4">
        <div className="flex items-center gap-2 rounded-lg bg-surface-soft py-1 pl-4 pr-1">
          <code className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap text-sm" tabIndex={0} aria-label="ที่อยู่สำหรับเชื่อมต่อ">{endpoint}</code>
          <Button variant="ghost" onClick={copy}><Copy size={16} aria-hidden /> คัดลอก</Button>
        </div>
        <p className="text-sm text-muted">แอดมินและ PM สร้างงานใหม่ผ่าน ChatGPT ได้เมื่อยืนยันงานนั้น ส่วนการแก้หรือลบงาน แก้โค้ด และ deploy ทำไม่ได้ ไม่ต้องส่งรหัสผ่านหรือ key ใดๆ ให้ ChatGPT</p>
        {admin && <p className="text-sm text-muted">ก่อนเชื่อมครั้งแรก เปิด OAuth Server กับ Dynamic Client Registration ใน Supabase และตั้ง Consent path เป็น <code>/oauth/consent</code></p>}
      </Panel>
      {admin && <WorkspaceBotSettings />}
    </>
  );
}
