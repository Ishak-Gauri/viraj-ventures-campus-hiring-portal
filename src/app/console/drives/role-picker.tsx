"use client";

import { useState } from "react";
import Link from "next/link";

export interface RoleOption {
  id: string;
  name: string;
  approved: number;
  liveTest: string | null;
}

/** Pick one or more job roles for a new drive. Each role gets its own test; students choose their role when registering. */
export function RolePicker({ roles }: { roles: RoleOption[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  if (!roles.length)
    return (
      <p className="text-sm text-slate-500">
        No job roles yet. <Link href="/console/banks" className="font-medium text-brand-700 hover:underline">Create role question banks</Link> first, or pick one common test above.
      </p>
    );
  const all = picked.length === roles.length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          {picked.length ? <b className="text-slate-900">{picked.length} role(s) selected</b> : "Select the roles you are hiring for in this drive (you can pick many)."}
        </p>
        <button type="button" onClick={() => setPicked(all ? [] : roles.map((r) => r.id))} className="text-sm font-medium text-brand-700 hover:underline">
          {all ? "Clear all" : "Select all"}
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {roles.map((r) => {
          const on = picked.includes(r.id);
          return (
            <label
              key={r.id}
              className={
                on
                  ? "flex cursor-pointer items-start gap-3 rounded-xl border-2 border-brand-500 bg-brand-50/60 p-3"
                  : "flex cursor-pointer items-start gap-3 rounded-xl border-2 border-slate-200 bg-white p-3 hover:border-brand-300"
              }
            >
              <input
                type="checkbox"
                name="jobRoleIds"
                value={r.id}
                checked={on}
                onChange={(e) => setPicked((p) => (e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id)))}
                className="mt-1 h-4 w-4 accent-brand-600"
              />
              <span className="min-w-0">
                <span className="block break-words font-semibold text-slate-900">{r.name}</span>
                <span className="block text-xs text-slate-500">{r.approved} approved question(s)</span>
                <span className={r.liveTest ? "block text-xs text-slate-600" : "block text-xs text-amber-700"}>
                  {r.liveTest ? `Test: ${r.liveTest}` : "No test yet — one will be made automatically"}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      {picked.length > 0 && (
        <label className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
          Test time for new tests
          <input
            name="roleDurationMinutes"
            type="number"
            min={5}
            max={600}
            placeholder="auto"
            className="h-9 w-24 rounded-md border border-slate-300 px-2 text-right text-sm"
            aria-label="Test time in minutes"
          />
          minutes <span className="text-xs text-slate-500">(leave empty to set it automatically)</span>
        </label>
      )}
    </div>
  );
}
