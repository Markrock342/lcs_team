"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckSquare, FolderKanban, HandCoins, MessageCircle, Plus, Receipt, Search, X } from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { useRole } from "@/components/RoleProvider";
import { EXTRA_NAV, MAIN_NAV, filterNavByAccess } from "@/lib/nav";
import { searchWorkspace, type WorkspaceSearchHit } from "@/lib/workspace-search";
import type { Permission } from "@/lib/permissions";

const ICONS = {
  task: CheckSquare,
  client: FolderKanban,
  message: MessageCircle,
  invoice: Receipt,
};

const QUICK_CREATE: { href: string; label: string; icon: typeof Plus; permission: Permission }[] = [
  { href: "/tasks?create=1", label: "สร้างงาน", icon: Plus, permission: "manage_tasks" },
  { href: "/clients?create=1", label: "สร้างโปรเจกต์", icon: Plus, permission: "manage_clients" },
  { href: "/finance?income=1", label: "รับเงิน", icon: HandCoins, permission: "manage_invoices" },
];

export function CommandPalette({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { can } = useRole();
  const canInvoice = can("manage_invoices");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<WorkspaceSearchHit[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(0);
  const latest = useRef(0);

  const search = useCallback(async (q: string) => {
    // พิมพ์ต่อระหว่างรอ ผลของคำเก่าต้องไม่ทับคำใหม่
    const round = ++latest.current;
    setLoading(true);
    setFailed(false);
    try {
      const items = await searchWorkspace(q, { includeInvoices: canInvoice });
      if (round === latest.current) { setResults(items); setActive(0); }
    } catch {
      if (round === latest.current) { setResults([]); setFailed(true); }
    } finally {
      if (round === latest.current) setLoading(false);
    }
  }, [canInvoice]);

  useEffect(() => {
    if (!open) {
      latest.current += 1;
      // ปิดแล้วล้างคำค้นเดิม
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setQuery("");
      setResults([]);
      setFailed(false);
      setLoading(false);
    }
  }, [open]);

  useEffect(() => {
    if (!query.trim() || query.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResults([]);
      setFailed(false);
      return;
    }
    const timer = setTimeout(() => void search(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query, search]);

  if (!open) return null;

  // ลูกศรเลือก Enter เปิด ไม่ต้องละมือจากคีย์บอร์ด
  function onSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    // Enter ระหว่างประกอบคำ (IME) เป็นการยืนยันตัวอักษร ไม่ใช่เปิดผล
    if (event.nativeEvent.isComposing || results.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = (active + (event.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
      setActive(next);
      document.getElementById(`search-hit-${next}`)?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Enter" && !loading && results[active]) {
      event.preventDefault();
      onClose();
      router.push(results[active].href);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="ค้นหา">
      <div className="space-y-3">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            autoFocus
            id="command-palette-search"
            aria-label="ค้นหา"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls="search-hits"
            aria-activedescendant={results.length > 0 ? `search-hit-${active}` : undefined}
            autoComplete="off"
            onKeyDown={onSearchKey}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ชื่องาน โปรเจกต์ หรือข้อความในแชท"
            className="w-full min-h-11 rounded-xl border border-control bg-card py-3 pl-9 pr-9 text-base"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="ล้างคำค้น"
              className="absolute right-2 top-1/2 flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center text-muted"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {query.length < 2 && (
          <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
            {[
              { title: "ทำเลย", items: QUICK_CREATE.filter((action) => can(action.permission)) },
              { title: "ไปที่หน้า", items: filterNavByAccess([...MAIN_NAV, ...EXTRA_NAV], can) },
            ].filter((group) => group.items.length > 0).map((group) => (
              <section key={group.title} aria-label={group.title}>
                <h3 className="px-3 pb-1 text-xs text-muted">{group.title}</h3>
                {group.items.map((action) => (
                  <button
                    key={action.href}
                    type="button"
                    onClick={() => {
                      onClose();
                      router.push(action.href);
                    }}
                    className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-card-hover lg:min-h-10"
                  >
                    <action.icon size={18} className="shrink-0 text-muted" aria-hidden />
                    <span className="min-w-0 truncate">{action.label}</span>
                  </button>
                ))}
              </section>
            ))}
          </div>
        )}

        {loading && <p className="py-4 text-center text-sm text-muted">กำลังค้นหา...</p>}
        {failed && !loading && (
          <div role="alert" className="rounded-xl bg-(--status-red-bg) p-4 text-sm text-(--status-red-fg)">
            <p>ค้นหาไม่สำเร็จ ตรวจการเชื่อมต่อแล้วลองอีกครั้ง</p>
            <Button type="button" variant="secondary" className="mt-3" onClick={() => void search(query.trim())}>ค้นหาอีกครั้ง</Button>
          </div>
        )}
        {!loading && !failed && query.length >= 2 && results.length === 0 && (
          <p className="py-4 text-center text-sm text-muted">ไม่พบสิ่งที่ค้นหา ลองใช้คำที่สั้นลง</p>
        )}
        <div id="search-hits" role="listbox" aria-label="ผลการค้นหา" className="max-h-[50vh] space-y-1 overflow-y-auto">
          {results.map((result, index) => {
            const Icon = ICONS[result.type];
            return (
              <Link
                key={`${result.type}-${result.id}`}
                id={`search-hit-${index}`}
                role="option"
                aria-selected={index === active}
                href={result.href}
                onClick={onClose}
                onMouseEnter={() => setActive(index)}
                className="flex min-h-11 items-center gap-3 rounded-lg px-3 py-2 aria-selected:bg-accent-soft"
              >
                <Icon size={18} className="shrink-0 text-muted" aria-hidden />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{result.title}</p>
                  <p className="truncate text-xs text-muted">{result.subtitle}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
