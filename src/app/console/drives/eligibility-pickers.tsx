"use client";

import { useState } from "react";
import { Select } from "@/components/ui/form";
import { EXPERIENCE_LEVELS, experienceLabel, experienceYears } from "@/lib/experience-levels";
import { experienceRuleText, isYearRun, yearRange, yearsText } from "@/lib/eligibility";
import { YearField, YearGrid } from "@/components/year-picker";

type Mode = "ANY" | "RANGE" | "PICK";

/**
 * Passing-out years for a drive: any year, a From–To range, or hand-picked years.
 * Submits one hidden "graduationYears" value ("2025, 2026, 2027"; empty = any year).
 */
export function GraduationYearPicker({ initial, error }: { initial: number[]; error?: string }) {
  const thisYear = new Date().getFullYear();

  const sorted = [...new Set(initial)].sort((a, b) => a - b);
  const [mode, setMode] = useState<Mode>(!sorted.length ? "ANY" : isYearRun(sorted) ? "RANGE" : "PICK");
  const [from, setFrom] = useState(sorted[0] ?? thisYear - 1);
  const [to, setTo] = useState(sorted[sorted.length - 1] ?? thisYear + 1);
  const [picked, setPicked] = useState<Set<number>>(new Set(sorted));

  const years = mode === "ANY" ? [] : mode === "RANGE" ? yearRange(from, to) : [...picked];
  const value = [...years].sort((a, b) => a - b).join(", ");

  const toggle = (y: number) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(y)) n.delete(y);
      else n.add(y);
      return n;
    });

  const tab = (m: Mode, label: string) => (
    <button
      type="button"
      onClick={() => {
        if (m === "PICK" && mode === "RANGE") setPicked(new Set(yearRange(from, to)));
        setMode(m);
      }}
      className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${mode === m ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200" : "text-slate-600 hover:text-slate-900"}`}
      aria-pressed={mode === m}
    >
      {label}
    </button>
  );

  return (
    <div>
      <div className="space-y-3">
        <div id="gy-mode" className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
          {tab("ANY", "Any year")}
          {tab("RANGE", "From – to")}
          {tab("PICK", "Pick years")}
        </div>

        {mode === "RANGE" && (
          <div className="space-y-2">
            <div className="grid max-w-md grid-cols-2 gap-3">
              <div>
                <span className="text-sm text-slate-700">From</span>
                <div className="mt-1">
                  <YearField label="From year" value={from} onChange={(y) => { setFrom(y); if (y > to) setTo(y); }} />
                </div>
              </div>
              <div>
                <span className="text-sm text-slate-700">To</span>
                <div className="mt-1">
                  <YearField label="To year" value={to} onChange={(y) => { setTo(y); if (y < from) setFrom(y); }} />
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {[
                ["This year's batch", thisYear, thisYear],
                ["Last 2 batches", thisYear - 1, thisYear],
                ["This + next year", thisYear, thisYear + 1],
                ["Last 3 years", thisYear - 2, thisYear],
              ].map(([label, a, b]) => (
                <button
                  key={String(label)}
                  type="button"
                  onClick={() => { setFrom(Number(a)); setTo(Number(b)); }}
                  className={`rounded-full border px-2.5 py-1 font-medium transition-colors ${from === a && to === b ? "border-ink bg-ink text-brand-300" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {to - from + 1 > 60 && <p className="text-xs text-red-600">A range can cover up to 60 years.</p>}
          </div>
        )}

        {mode === "PICK" && (
          <div className="max-w-sm">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <YearGrid focusYear={sorted[sorted.length - 1] ?? thisYear} selected={(y) => picked.has(y)} onPick={toggle} />
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
              <span className="text-slate-600">{picked.size} selected</span>
              {picked.size > 0 && (
                <button type="button" className="font-medium text-slate-600 hover:text-red-600" onClick={() => setPicked(new Set())}>
                  Clear
                </button>
              )}
              <span className="text-slate-400">Use ‹ › for earlier or later years</span>
            </div>
          </div>
        )}

        {mode !== "ANY" && years.length === 0 && <p className="text-xs text-amber-700">No year picked — this will allow every year.</p>}
        <input type="hidden" name="graduationYears" value={value} />
      </div>
      <Note error={error} text={mode === "ANY" ? "Every passing-out year can apply." : `Allowed: ${yearsText(years)}`} />
    </div>
  );
}

/** Work experience needed for a drive: minimum and maximum years (Fresher … 10+). */
export function ExperienceRangePicker({
  initialMin,
  initialMax,
  error,
}: {
  initialMin: number | null;
  initialMax: number | null;
  error?: string;
}) {
  const [min, setMin] = useState<string>(initialMin == null ? "" : String(initialMin));
  const [max, setMax] = useState<string>(initialMax == null ? "" : String(initialMax));
  const lo = min === "" ? null : Number(min);
  const hi = max === "" ? null : Number(max);
  const bad = lo != null && hi != null && lo > hi;
  const rule = experienceRuleText(lo, hi);

  return (
    <div>
      <div className="grid max-w-md grid-cols-2 gap-3">
        <label className="text-sm text-slate-700">
          Minimum
          <Select id="minExperienceYears" name="minExperienceYears" value={min} onChange={(e) => setMin(e.target.value)} className="mt-1">
            <option value="">No minimum</option>
            {EXPERIENCE_LEVELS.map((l) => (
              <option key={l} value={experienceYears(l)}>{experienceLabel(l)}</option>
            ))}
          </Select>
        </label>
        <label className="text-sm text-slate-700">
          Maximum
          <Select id="maxExperienceYears" name="maxExperienceYears" value={max} onChange={(e) => setMax(e.target.value)} className="mt-1">
            <option value="">No maximum</option>
            {EXPERIENCE_LEVELS.map((l) => (
              <option key={l} value={experienceYears(l)}>{experienceLabel(l)}</option>
            ))}
          </Select>
        </label>
      </div>
      <div className="mt-2 flex flex-wrap gap-2 text-xs">
        {[
          { label: "Freshers only", lo: "0", hi: "0" },
          { label: "0–2 years", lo: "0", hi: "2" },
          { label: "2–5 years", lo: "2", hi: "5" },
          { label: "5+ years", lo: "5", hi: "" },
          { label: "Anyone", lo: "", hi: "" },
        ].map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => {
              setMin(p.lo);
              setMax(p.hi);
            }}
            className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-700 hover:bg-slate-50"
          >
            {p.label}
          </button>
        ))}
      </div>
      <Note
        error={error ?? (bad ? "Maximum must be the same as or more than the minimum." : undefined)}
        text={rule ? `Candidates see: ${rule}` : "Anyone can apply — freshers and experienced."}
      />
    </div>
  );
}

/** Help or error line under a picker. */
function Note({ text, error }: { text: string; error?: string }) {
  return error ? (
    <p className="mt-2 text-xs text-red-600" role="alert">{error}</p>
  ) : (
    <p className="mt-2 text-xs text-slate-500">{text}</p>
  );
}

const EXP_PRESETS = [
  { label: "Freshers only", lo: "0", hi: "0" },
  { label: "0–2 years", lo: "0", hi: "2" },
  { label: "2–5 years", lo: "2", hi: "5" },
  { label: "5+ years", lo: "5", hi: "" },
  { label: "Anyone", lo: "", hi: "" },
];

/**
 * Work experience per job role (New drive form). One row per ticked role: minimum, maximum and the
 * line candidates see when they pick that role. Sends roleExpMin_<id> / roleExpMax_<id>.
 */
export function RoleExperienceTable({ roles }: { roles: { id: string; name: string }[] }) {
  const [rules, setRules] = useState<Record<string, { min: string; max: string }>>({});
  const get = (id: string) => rules[id] ?? { min: "", max: "" };
  const set = (id: string, patch: Partial<{ min: string; max: string }>) =>
    setRules((r) => ({ ...r, [id]: { ...get(id), ...patch } }));
  const applyAll = (lo: string, hi: string) =>
    setRules((r) => {
      const n = { ...r };
      for (const x of roles) n[x.id] = { min: lo, max: hi };
      return n;
    });
  const sel =
    "h-9 w-full rounded-lg border border-slate-300 bg-white pl-2.5 pr-7 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20";

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50/60 px-3 py-2.5 text-xs">
        <span className="font-medium text-slate-600">Apply to all roles:</span>
        {EXP_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            onClick={() => applyAll(p.lo, p.hi)}
            className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-slate-700 transition-colors hover:border-brand-300 hover:bg-brand-50"
          >
            {p.label}
          </button>
        ))}
      </div>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200 text-left text-xs font-semibold text-slate-500">
            <th scope="col" className="px-3 py-2 font-semibold">Job role</th>
            <th scope="col" className="w-44 px-3 py-2 font-semibold">Minimum</th>
            <th scope="col" className="w-44 px-3 py-2 font-semibold">Maximum</th>
            <th scope="col" className="hidden px-3 py-2 font-semibold md:table-cell">Candidates see</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {roles.map((r) => {
            const v = get(r.id);
            const lo = v.min === "" ? null : Number(v.min);
            const hi = v.max === "" ? null : Number(v.max);
            const bad = lo != null && hi != null && lo > hi;
            const text = experienceRuleText(lo, hi) ?? "Anyone can apply";
            return (
              <tr key={r.id} className="align-top">
                <td className="px-3 py-2.5 font-medium text-slate-900">
                  {r.name}
                  <span className={`mt-0.5 block text-xs font-normal md:hidden ${bad ? "text-red-600" : "text-slate-500"}`}>
                    {bad ? "Maximum is below the minimum" : text}
                  </span>
                </td>
                <td className="px-3 py-2">
                  <select name={`roleExpMin_${r.id}`} value={v.min} onChange={(e) => set(r.id, { min: e.target.value })} className={sel} aria-label={`${r.name}: minimum experience`}>
                    <option value="">No minimum</option>
                    {EXPERIENCE_LEVELS.map((l) => (
                      <option key={l} value={experienceYears(l)}>{experienceLabel(l)}</option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-2">
                  <select name={`roleExpMax_${r.id}`} value={v.max} onChange={(e) => set(r.id, { max: e.target.value })} className={sel} aria-label={`${r.name}: maximum experience`}>
                    <option value="">No maximum</option>
                    {EXPERIENCE_LEVELS.map((l) => (
                      <option key={l} value={experienceYears(l)}>{experienceLabel(l)}</option>
                    ))}
                  </select>
                </td>
                <td className={`hidden px-3 py-2.5 md:table-cell ${bad ? "text-red-600" : "text-slate-600"}`}>
                  {bad ? "Maximum is below the minimum" : text}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
