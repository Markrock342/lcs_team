"use client";

import { Hourglass, LogOut, RefreshCw } from "lucide-react";
import { Button } from "./ui";
import { Logo } from "./Logo";
import { signOutAndLeave } from "@/lib/sign-out";

/** หน้าเดียวที่บัญชีซึ่งยังไม่ได้รับสิทธิ์มองเห็น */
export function PendingAccess({ name }: { name: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-4">
      <section className="w-full max-w-md rounded-3xl border border-border bg-card p-6 text-center sm:p-8">
        <div className="flex justify-center"><Logo size="sm" /></div>
        <div className="mx-auto mt-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-(--status-amber-bg) text-(--status-amber-fg)">
          <Hourglass size={26} aria-hidden />
        </div>
        <h1 className="mt-4 text-xl font-semibold">รอผู้ดูแลให้สิทธิ์</h1>
        <p className="mt-2 text-[0.9375rem] text-muted">
          สวัสดี {name} บัญชีของคุณพร้อมแล้ว เหลือให้ผู้ดูแลกำหนดบทบาทก่อนเริ่มใช้งาน
        </p>
        <div className="mt-6 grid gap-2">
          <Button onClick={() => window.location.reload()}><RefreshCw size={16} /> ตรวจสิทธิ์อีกครั้ง</Button>
          <Button variant="secondary" onClick={() => void signOutAndLeave()}><LogOut size={16} /> ออกจากระบบ</Button>
        </div>
      </section>
    </main>
  );
}
