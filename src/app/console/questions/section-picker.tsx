"use client";

import { useEffect, useId, useState } from "react";
import { Plus } from "lucide-react";

/**
 * Section (subject) for a question. Shows the sections this role bank already uses as quick picks,
 * and lets you type a new one. Section names decide which section a question lands in on a test paper.
 */
export function SectionPicker({ roleId, value, onChange, locked, invalid }: { roleId: string; value: string; onChange: (v: string) => void; locked?: boolean; invalid?: boolean }) {
  const listId = useId();
  const [sections, setSections] = useState<{ name: string; count: number }[]>([]);
  useEffect(() => {
    setSections([]);
    if (!roleId) return;
    const ctrl = new AbortController();
    fetch(`/api/console/bank-sections?role=${encodeURIComponent(roleId)}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { sections: { name: string; count: number }[] } | null) => d && setSections(d.sections))
      .catch(() => {});
    return () => ctrl.abort();
  }, [roleId]);
  const known = sections.some((s) => s.name.toLowerCase() === value.trim().toLowerCase());

  return (
    <div className="space-y-2">
      <input
        id="subject"
        value={value}
        list={listId}
        readOnly={locked}
        maxLength={120}
        onChange={(e) => onChange(e.target.value)}
        placeholder={roleId ? "Pick below or type a new section, e.g. Aptitude" : "Choose the job role first"}
        aria-invalid={invalid || undefined}
        className={`h-10 w-full rounded-lg border bg-white px-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 ${invalid ? "border-red-400" : "border-slate-300 focus:border-brand-500"} ${locked ? "bg-slate-50 text-slate-700" : ""}`}
      />
      <datalist id={listId}>
        {sections.map((s) => (
          <option key={s.name} value={s.name} />
        ))}
      </datalist>
      {!locked && sections.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {sections.slice(0, 12).map((s) => {
            const on = s.name.toLowerCase() === value.trim().toLowerCase();
            return (
              <button
                key={s.name}
                type="button"
                onClick={() => onChange(s.name)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${on ? "border-ink bg-ink text-brand-300" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"}`}
              >
                {s.name} <span className={on ? "text-brand-300/80" : "text-slate-400"}>{s.count}</span>
              </button>
            );
          })}
        </div>
      )}
      {!locked && value.trim() && !known && roleId && (
        <p className="flex items-center gap-1 text-xs text-brand-800">
          <Plus className="h-3.5 w-3.5" aria-hidden /> New section “{value.trim()}” will be created in this bank.
        </p>
      )}
    </div>
  );
}
