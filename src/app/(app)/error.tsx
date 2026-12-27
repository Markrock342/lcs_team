"use client";

import Link from "next/link";
import { useEffect } from "react";
import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 py-20 text-center" role="alert">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-(--status-red-bg) text-(--status-red-fg)">
        <TriangleAlert size={26} aria-hidden />
      </span>
      <h1 className="text-xl font-semibold">หน้านี้เปิดไม่สำเร็จ</h1>
      <p className="text-[0.9375rem] text-muted">ข้อมูลของคุณยังอยู่ครบ ลองเปิดอีกครั้งได้เลย</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button onClick={retry}>ลองอีกครั้ง</Button>
        <Link href="/today" className="inline-flex min-h-11 items-center rounded-xl border border-border bg-card px-4 text-sm hover:bg-card-hover">
          ไปหน้าวันนี้
        </Link>
      </div>
    </div>
  );
}
