"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Card } from "@/components/ui";
import { PageHeader, PageShell } from "@/components/mobile-ui";
import { useRole } from "@/components/RoleProvider";
import { MORE_NAV, filterNavByAccess } from "@/lib/nav";

export default function MorePage() {
  const { can } = useRole();

  return (
    <PageShell width="compact">
      <PageHeader title="เพิ่มเติม" />
      <Card className="stagger divide-y divide-border overflow-hidden">
        {filterNavByAccess(MORE_NAV, can).map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="group flex min-h-16 touch-manipulation items-center gap-4 px-4 py-3 hover:bg-card-hover active:bg-surface-raised"
          >
            <span data-tone={item.tone} className="menu-chip" aria-hidden><item.icon size={20} /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{item.label}</span>
              {item.desc && <span className="block text-sm text-muted">{item.desc}</span>}
            </span>
            <ChevronRight size={18} className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
          </Link>
        ))}
      </Card>
    </PageShell>
  );
}
