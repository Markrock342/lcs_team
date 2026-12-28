"use client";

import { CommandPalette } from "@/components/CommandPalette";
import { PageHeader, PageShell } from "@/components/mobile-ui";
import { Button, EmptyState } from "@/components/ui";
import { Search } from "lucide-react";
import { useState } from "react";

export default function SearchPage() {
  const [open, setOpen] = useState(true);

  return (
    <PageShell>
      <PageHeader title="ค้นหา" />
      <CommandPalette open={open} onClose={() => setOpen(false)} />
      {!open && (
        <EmptyState icon={<Search size={26} />} title="ค้นหาจากที่เดียว" description="งาน โปรเจกต์ ข้อความ และเอกสาร กด Ctrl K ได้จากทุกหน้า" action={<Button onClick={() => setOpen(true)}>เปิดค้นหา</Button>} />
      )}
    </PageShell>
  );
}
