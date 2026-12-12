"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { DriveCustomField } from "@/lib/types";

const SUGGESTIONS = ["CGPA", "10th percentage", "12th percentage", "Backlogs", "LinkedIn profile", "GitHub profile", "Current city", "Preferred job location"];

const toKey = (label: string) =>
  label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40) || "field";

/**
 * Simple editor for extra registration questions. Writes the old "key: Label*" text
 * into a hidden field, so the server format does not change.
 */
export function RegistrationFields({ initial, error }: { initial: DriveCustomField[]; error?: string }) {
  const [rows, setRows] = useState<DriveCustomField[]>(initial);

  const serialized = useMemo(() => {
    const used = new Set<string>();
    return rows
      .filter((r) => r.label.trim())
      .map((r) => {
        let key = r.key || toKey(r.label);
        let n = 2;
        while (used.has(key)) key = `${toKey(r.label)}_${n++}`;
        used.add(key);
        return `${key}: ${r.label.trim().replace(/\*+$/, "")}${r.required ? "*" : ""}`;
      })
      .join("\n");
  }, [rows]);

  const update = (i: number, patch: Partial<DriveCustomField>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const add = (label = "") => setRows((rs) => [...rs, { key: "", label, required: false }]);

  return (
    <div className="space-y-3">
      <input type="hidden" name="customFields" value={serialized} />
      {rows.length === 0 && <p className="text-sm text-slate-500">No additional fields. Students fill in the standard details only (name, e-mail, mobile, college, course, passing-out year).</p>}
      {rows.map((r, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2">
          <span className="w-6 text-center text-xs font-semibold text-slate-400">{i + 1}</span>
          <input
            value={r.label}
            onChange={(e) => update(i, { label: e.target.value, key: r.key && initial.some((x) => x.key === r.key) ? r.key : "" })}
            placeholder="Field label, e.g. CGPA"
            aria-label={`Extra question ${i + 1}`}
            maxLength={80}
            className="h-10 min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={r.required} onChange={(e) => update(i, { required: e.target.checked })} className="h-4 w-4 accent-brand-600" />
            Required
          </label>
          <button
            type="button"
            onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
            className="grid h-9 w-9 place-items-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
            aria-label="Remove question"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => add()}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-slate-50"
        >
          <Plus className="h-4 w-4" /> Add field
        </button>
        <span className="text-xs text-slate-500">Quick add:</span>
        {SUGGESTIONS.filter((s) => !rows.some((r) => r.label.toLowerCase() === s.toLowerCase())).map((s) => (
          <button key={s} type="button" onClick={() => add(s)} className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 hover:border-brand-300 hover:bg-brand-50">
            + {s}
          </button>
        ))}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}
