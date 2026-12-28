"use client";

import { Check } from "lucide-react";
import { Avatar } from "@/components/ui";
import type { Profile } from "@/lib/types";

/** เลือกคนด้วยการแตะครั้งเดียว เลือกได้หลายคน */
export function PeopleChips({ label, hint, people, me, value, onChange }: {
  label: string;
  hint?: string;
  people: Profile[];
  /** ตัวเองอยู่ชิปแรกเสมอ */
  me?: string;
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const sorted = [...people].sort((a, b) => Number(b.id === me) - Number(a.id === me));
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium">{label}</p>
      <div role="group" aria-label={label} className="flex flex-wrap gap-2">
        {sorted.map((person) => {
          const active = value.includes(person.id);
          return (
            <button
              key={person.id}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(active ? value.filter((id) => id !== person.id) : [...value, person.id])}
              className={`inline-flex min-h-11 max-w-full shrink-0 touch-manipulation items-center gap-2 rounded-full border py-1 pl-1.5 pr-3.5 text-sm font-medium transition-colors ${
                active ? "border-accent bg-accent-soft text-accent" : "border-border bg-card hover:bg-card-hover"
              }`}
            >
              {active
                ? <span className="check-pop flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent"><Check size={15} /></span>
                : <Avatar name={person.display_name} src={person.avatar_url} size="sm" />}
              <span className="truncate">{person.display_name}{person.id === me && <span className="font-normal text-muted"> (ฉัน)</span>}</span>
            </button>
          );
        })}
      </div>
      {hint && <p className="text-sm text-muted">{hint}</p>}
    </div>
  );
}
