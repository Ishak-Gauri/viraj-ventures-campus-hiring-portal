"use client";

import { useActionState, useState } from "react";
import { Check, Loader2 } from "lucide-react";
import type { ActionState } from "@/lib/action-state";
import { EXPERIENCE_LEVELS, experienceLabel, experienceYears } from "@/lib/experience-levels";
import { experienceRuleText } from "@/lib/eligibility";

/**
 * Work experience for one job role on the drive's edit page. Empty min and max = the drive's rule applies.
 * Candidates who pick this role are checked against this rule.
 */
export function RoleExperienceForm({
  action,
  initialMin,
  initialMax,
  driveRule,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  initialMin: number | null;
  initialMax: number | null;
  /** The drive's own rule in words (what applies when this role has none) */
  driveRule: string | null;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const [min, setMin] = useState(initialMin == null ? "" : String(initialMin));
  const [max, setMax] = useState(initialMax == null ? "" : String(initialMax));
  const own = min !== "" || max !== "";
  const lo = min === "" ? null : Number(min);
  const hi = max === "" ? null : Number(max);
  const shown = own ? (experienceRuleText(lo, hi) ?? "Anyone") : `${driveRule ?? "Anyone"} (drive rule)`;
  const dirty = min !== (initialMin == null ? "" : String(initialMin)) || max !== (initialMax == null ? "" : String(initialMax));
  const sel =
    "h-8 rounded-md border border-slate-300 bg-white pl-2 pr-7 text-xs text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20";

  return (
    <form action={formAction} className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2 text-xs">
      <span className="font-medium text-slate-700">Experience</span>
      <select name="minExperienceYears" value={min} onChange={(e) => setMin(e.target.value)} className={sel} aria-label="Minimum experience">
        <option value="">No minimum</option>
        {EXPERIENCE_LEVELS.map((l) => (
          <option key={l} value={experienceYears(l)}>{experienceLabel(l)}</option>
        ))}
      </select>
      <span className="text-slate-400">to</span>
      <select name="maxExperienceYears" value={max} onChange={(e) => setMax(e.target.value)} className={sel} aria-label="Maximum experience">
        <option value="">No maximum</option>
        {EXPERIENCE_LEVELS.map((l) => (
          <option key={l} value={experienceYears(l)}>{experienceLabel(l)}</option>
        ))}
      </select>
      <span className="text-slate-500">Candidates see: <b className="font-medium text-slate-800">{shown}</b></span>
      <span className="ml-auto flex items-center gap-2">
        {state.error && <span className="text-red-600" role="alert">{state.error}</span>}
        {state.ok && !dirty && (
          <span className="inline-flex items-center gap-1 text-emerald-700">
            <Check className="h-3.5 w-3.5" aria-hidden /> Saved
          </span>
        )}
        <button
          type="submit"
          disabled={pending || !dirty}
          className="inline-flex h-8 items-center gap-1.5 rounded-md bg-ink px-3 font-semibold text-brand-300 transition-opacity disabled:opacity-40"
        >
          {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
          Save
        </button>
      </span>
    </form>
  );
}
