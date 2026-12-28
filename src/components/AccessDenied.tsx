"use client";

import Link from "next/link";
import { Lock } from "lucide-react";

export function AccessDenied({
  title = "ไม่มีสิทธิ์เข้าถึง",
  message = "บัญชีของคุณยังเปิดหน้านี้ไม่ได้ ถ้าต้องใช้ให้ขอสิทธิ์จากผู้ดูแล",
}: {
  title?: string;
  message?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-24 px-6 animate-fade-in">
      <div className="w-16 h-16 rounded-2xl bg-card border border-border flex items-center justify-center mb-4">
        <Lock size={28} className="text-muted" />
      </div>
      <h2 className="text-lg font-semibold mb-1">{title}</h2>
      <p className="text-sm text-muted max-w-sm">{message}</p>
      <Link
        href="/today"
        className="mt-6 px-4 py-2 rounded-xl bg-accent-soft text-accent text-sm font-medium hover:bg-accent-soft transition-colors"
      >
        กลับไปหน้าวันนี้
      </Link>
    </div>
  );
}
