"use client";

import { useActionState, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";

export interface SectionValues {
  title: string;
  description: string;
  questionCount: number;
  weightage: number;
  minPercentage: number | null;
  easy: number;
  medium: number;
  hard: number;
}

const num = (v: string) => (v === "" ? 0 : Math.max(0, Math.floor(Number(v) || 0)));

/**
 * Section settings: name, how many questions each student gets, optional cut-off and weightage,
 * and an optional easy / medium / hard split. The split is checked live, so the form can't be
 * saved while it doesn't add up.
 */
export function SectionForm({
  action,
  values,
  readOnly,
  submitLabel = "Save section",
  ready,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  values?: SectionValues;
  readOnly?: boolean;
  submitLabel?: string;
  /** Ready (approved) questions in this section's pool, by difficulty — shows what is available */
  ready?: { EASY: number; MEDIUM: number; HARD: number };
}) {
  const [state, formAction] = useActionState(action, {});
  const f = state.fields ?? {};
  const [count, setCount] = useState(String(values?.questionCount ?? 10));
  const startMix = (values?.easy ?? 0) + (values?.medium ?? 0) + (values?.hard ?? 0) > 0;
  const [useMix, setUseMix] = useState(startMix);
  const [mix, setMix] = useState({ easy: String(values?.easy ?? 0), medium: String(values?.medium ?? 0), hard: String(values?.hard ?? 0) });

  const total = num(count);
  const mixTotal = num(mix.easy) + num(mix.medium) + num(mix.hard);
  const mixOk = !useMix || mixTotal === total;
  const readyTotal = ready ? ready.EASY + ready.MEDIUM + ready.HARD : null;

  function split() {
    const e = Math.round(total * 0.3);
    const h = Math.round(total * 0.2);
    setMix({ easy: String(e), medium: String(Math.max(0, total - e - h)), hard: String(h) });
  }
  function fillRest(key: "easy" | "medium" | "hard") {
    const others = (["easy", "medium", "hard"] as const).filter((k) => k !== key).reduce((n, k) => n + num(mix[k]), 0);
    setMix((m) => ({ ...m, [key]: String(Math.max(0, total - others)) }));
  }

  return (
    <form action={formAction}>
      <fieldset disabled={readOnly} className="min-w-0 space-y-5">
        {state.error && <FormAlert>{state.error}</FormAlert>}
        {state.message && <FormAlert tone="success">{state.message}</FormAlert>}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
          <Field label="Section name" htmlFor="sec-title" required error={f.title} className="sm:col-span-2 lg:col-span-1">
            <Input id="sec-title" name="title" defaultValue={values?.title} required maxLength={120} placeholder="e.g. Quantitative aptitude" />
          </Field>
          <Field
            label="Questions per student"
            htmlFor="sec-count"
            required
            error={f.questionCount}
            hint={readyTotal != null ? `${readyTotal} ready in this section` : "Picked at random from the section"}
          >
            <Input id="sec-count" name="questionCount" type="number" min={1} max={500} value={count} onChange={(e) => setCount(e.target.value)} required />
          </Field>
          <Field label="Cut-off (%)" htmlFor="sec-cut" error={f.minPercentage} hint="Optional · must score this">
            <Input id="sec-cut" name="minPercentage" type="number" min={0} max={100} step={0.5} defaultValue={values?.minPercentage ?? ""} placeholder="None" />
          </Field>
          <Field label="Weightage" htmlFor="sec-weight" error={f.weightage} hint="Only if weightage is on">
            <Input id="sec-weight" name="weightage" type="number" min={0} step={0.5} defaultValue={values?.weightage ?? 1} />
          </Field>
        </div>

        {/* Difficulty split */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/60">
          <label className="flex cursor-pointer items-start gap-3 px-4 py-3">
            <input
              type="checkbox"
              checked={useMix}
              onChange={(e) => {
                setUseMix(e.target.checked);
                if (e.target.checked && mixTotal === 0) split();
              }}
              className="mt-0.5 h-4 w-4 accent-brand-600"
            />
            <span>
              <span className="block text-sm font-medium text-slate-900">Fix the easy / medium / hard split</span>
              <span className="block text-xs text-slate-500">Off: questions are picked at random from all ready ones. On: each student gets exactly this many of each level.</span>
            </span>
          </label>
          {useMix ? (
            <div className="space-y-3 border-t border-slate-200 px-4 py-4">
              <div className="grid grid-cols-3 gap-3">
                {(
                  [
                    ["easy", "Easy", "EASY", "text-emerald-700"],
                    ["medium", "Medium", "MEDIUM", "text-amber-700"],
                    ["hard", "Hard", "HARD", "text-red-700"],
                  ] as const
                ).map(([key, label, d, tone]) => (
                  <div key={key}>
                    <label htmlFor={`sec-${key}`} className={`mb-1.5 flex items-center justify-between text-sm font-medium ${tone}`}>
                      {label}
                      {!readOnly && (
                        <button type="button" onClick={() => fillRest(key)} className="text-xs font-medium text-slate-500 hover:text-slate-900" title={`Set ${label} to the rest of the count`}>
                          Fill rest
                        </button>
                      )}
                    </label>
                    <Input id={`sec-${key}`} name={key} type="number" min={0} value={mix[key]} onChange={(e) => setMix((m) => ({ ...m, [key]: e.target.value }))} />
                    {ready && <p className="mt-1 text-xs text-slate-500">{ready[d]} ready</p>}
                  </div>
                ))}
              </div>
              <div
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm ${mixOk ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200" : "bg-amber-50 text-amber-900 ring-1 ring-amber-200"}`}
                role="status"
              >
                <span className="flex items-center gap-2">
                  {mixOk ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <AlertTriangle className="h-4 w-4" aria-hidden />}
                  {mixOk
                    ? `Easy + Medium + Hard = ${mixTotal}, matches ${total} questions per student.`
                    : `Easy + Medium + Hard = ${mixTotal}, but each student gets ${total}. ${mixTotal > total ? `Remove ${mixTotal - total}.` : `Add ${total - mixTotal} more.`}`}
                </span>
                {!mixOk && !readOnly && (
                  <span className="flex gap-3">
                    <button type="button" onClick={split} className="font-medium underline-offset-2 hover:underline">Split 30 / 50 / 20</button>
                    <button type="button" onClick={() => setCount(String(mixTotal || 1))} className="font-medium underline-offset-2 hover:underline">Set count to {mixTotal}</button>
                  </span>
                )}
              </div>
            </div>
          ) : (
            <>
              <input type="hidden" name="easy" value="0" />
              <input type="hidden" name="medium" value="0" />
              <input type="hidden" name="hard" value="0" />
            </>
          )}
        </div>

        <input type="hidden" name="description" value={values?.description ?? ""} />
        {!readOnly && (
          <div className="flex items-center justify-end gap-3">
            {!mixOk && <span className="text-xs text-amber-800">Fix the split to save.</span>}
            <SubmitButton size="sm" pendingText="Saving…" disabled={!mixOk}>
              {submitLabel}
            </SubmitButton>
          </div>
        )}
      </fieldset>
    </form>
  );
}
