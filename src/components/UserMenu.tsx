"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { LogOut, Moon, Settings, Sun, Users } from "lucide-react";
import { Avatar, ProfileRoleBadges } from "@/components/ui";
import { useTheme } from "@/components/ThemeProvider";
import { useRole } from "@/components/RoleProvider";
import { signOutAndLeave } from "@/lib/sign-out";

const ITEM = "flex min-h-11 w-full items-center gap-3 px-4 text-left text-sm hover:bg-card-hover";

/** เมนูที่รูปโปรไฟล์: ตั้งค่า ธีม จัดการทีม ออกจากระบบ */
export function UserMenu({ wide = false }: { wide?: boolean }) {
  const { profile, isAdmin } = useRole();
  const { theme, toggle } = useTheme();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: PointerEvent) {
      if (!boxRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    }
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!profile) return null;
  const close = () => setOpen(false);

  return (
    <div className={`relative ${wide ? "min-w-0 flex-1" : ""}`} ref={boxRef}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-label={`เมนูของ ${profile.display_name}`}
        className={`menu-link flex items-center rounded-lg hover:bg-rail-hover active:bg-rail-hover ${wide ? "h-11 w-full gap-2.5 px-2 text-left" : "size-11 justify-center"}`}
      >
        <Avatar name={profile.display_name} src={profile.avatar_url} size="sm" />
        {wide && <span className="min-w-0 flex-1 truncate text-sm font-medium text-rail-fg">{profile.display_name}</span>}
      </button>
      {open && (
        <div className="menu-pop off-rail fixed right-3 top-[calc(3.5rem+env(safe-area-inset-top,0px))] z-50 w-64 overflow-hidden rounded-2xl border border-border bg-card text-foreground shadow-(--shadow-float) lg:bottom-3 lg:left-[calc(var(--rail-width)+0.5rem)] lg:right-auto lg:top-auto">
          <div className="border-b border-border px-4 py-3">
            <p className="truncate font-semibold">{profile.display_name}</p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted">@{profile.username}</span>
              <ProfileRoleBadges profile={profile} size="xs" />
            </div>
          </div>
          <div className="py-1">
            <Link href="/settings" onClick={close} className={ITEM}><Settings size={18} className="text-muted" /> ตั้งค่า</Link>
            {isAdmin && <Link href="/team" onClick={close} className={ITEM}><Users size={18} className="text-muted" /> จัดการทีม</Link>}
            <button type="button" onClick={toggle} className={ITEM}>
              {theme === "dark" ? <Sun size={18} className="text-muted" /> : <Moon size={18} className="text-muted" />}
              {theme === "dark" ? "ใช้ธีมสว่าง" : "ใช้ธีมมืด"}
            </button>
            <button type="button" onClick={() => void signOutAndLeave()} className={`${ITEM} text-(--status-red-fg)`}>
              <LogOut size={18} /> ออกจากระบบ
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
