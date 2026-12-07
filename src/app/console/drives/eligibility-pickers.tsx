"use client";

import { useMemo, useState } from "react";
import { Field, Select } from "@/components/ui/form";
import { EXPERIENCE_LEVELS, experienceLabel, experienceYears } from "@/lib/experience-levels";
import { adminYearChoices, experienceRuleText, isYearRun, yearRange, yearsText } from "@/lib/eligibility";

type Mode = "ANY" | "RANGE" | "PICK";

/**
 * Passing-out years for a drive: any year, a From–To range, or hand-picked years.
 * Submits one hidden "graduationYears" value ("2025, 2026, 2027"; empty = any year).
 */
export function GraduationYearPicker({ initial, error }: { initial: number[]; error?: string }) {
  const thisYear = new Date().getFullYear();
  const choices = useMemo(() => {
    // Keep years already saved on the drive even if they are outside the normal list.
    const all = new Set([...adminYearChoices(), ...initial]);
    return [...all].sort((a, b) => b - a);
  }, [initial]);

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
      className={`rounded-md px-3 py-1.5 text-sm font-medium ${mode === m ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200" : "text-slate-600 hover:text-slate-900"}`}
      aria-pressed={mode === m}
    >
      {label}
    </button>
  );

  return (
    <Field label="Passing-out years" htmlFor="gy-mode" error={error} hint={mode === "ANY" ? "Every year is allowed." : `Allowed: ${yearsText(years)}`}>
      <div className="space-y-3">
        <div id="gy-mode" className="inline-flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
          {tab("ANY", "Any year")}
          {tab("RANGE", "From – to")}
          {tab("PICK", "Pick years")}
        </div>

        {mode === "RANGE" && (
          <div className="grid grid-cols-2 gap-3">
            <label className="text-sm text-slate-700">
              From
              <Select value={from} onChange={(e) => setFrom(Number(e.target.value))} className="mt-1" aria-label="From year">
                {choices.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </Select>
            </label>
            <label className="text-sm text-slate-700">
              To
              <Select value={to} onChange={(e) => setTo(Number(e.target.value))} className="mt-1" aria-label="To year">
                {choices.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </Select>
            </label>
          </div>
        )}

        {mode === "PICK" && (
          <div>
            <div className="max-h-48 overflow-y-auto rounded-lg border border-slate-200 p-2" role="group" aria-label="Pick passing-out years">
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                {choices.map((y) => {
                  const on = picked.has(y);
                  return (
                    <button
                      key={y}
                      type="button"
                      onClick={() => toggle(y)}
                      aria-pressed={on}
                      className={`rounded-md px-2 py-1.5 text-sm tabular-nums ring-1 ${on ? "bg-brand-600 text-white ring-brand-600" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"}`}
                    >
                      {y}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="mt-2 flex gap-3 text-xs">
              <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => setPicked(new Set())}>
                Clear
              </button>
              <span className="text-slate-500">{picked.size} selected · scroll for older years</span>
            </div>
          </div>
        )}

        {mode !== "ANY" && years.length === 0 && <p className="text-xs text-amber-700">No year picked — this will allow every year.</p>}
        <input type="hidden" name="graduationYears" value={value} />
      </div>
    </Field>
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
    <Field
      label="Work experience"
      htmlFor="minExperienceYears"
      error={error ?? (bad ? "Maximum must be the same as or more than the minimum." : undefined)}
      hint={rule ? `Candidates need: ${rule}` : "Anyone can apply (freshers and experienced)."}
    >
      <div className="grid grid-cols-2 gap-3">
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
    </Field>
  );
}
