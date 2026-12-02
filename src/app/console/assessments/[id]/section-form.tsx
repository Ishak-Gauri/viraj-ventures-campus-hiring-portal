"use client";

import { useActionState } from "react";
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

export function SectionForm({
  action,
  values,
  readOnly,
  submitLabel = "Save section",
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  values?: SectionValues;
  readOnly?: boolean;
  submitLabel?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const f = state.fields ?? {};
  return (
    <form action={formAction}>
      <fieldset disabled={readOnly} className="space-y-4">
        {state.error && <FormAlert>{state.error}</FormAlert>}
        {state.message && <FormAlert tone="success">{state.message}</FormAlert>}
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Section title" htmlFor="title" required error={f.title} className="sm:col-span-2">
            <Input name="title" defaultValue={values?.title} required placeholder="Quantitative aptitude" />
          </Field>
          <Field label="Questions" htmlFor="questionCount" required error={f.questionCount}>
            <Input name="questionCount" type="number" min={1} defaultValue={values?.questionCount ?? 10} required />
          </Field>
          <Field label="Weightage" htmlFor="weightage" error={f.weightage} hint="Used if weightage is on">
            <Input name="weightage" type="number" min={0} step={0.5} defaultValue={values?.weightage ?? 1} />
          </Field>
          <Field label="Section cut-off (%)" htmlFor="minPercentage" error={f.minPercentage} hint="Optional">
            <Input name="minPercentage" type="number" min={0} max={100} step={0.5} defaultValue={values?.minPercentage ?? ""} />
          </Field>
          <Field label="Easy" htmlFor="easy" hint="Difficulty mix (optional)">
            <Input name="easy" type="number" min={0} defaultValue={values?.easy ?? 0} />
          </Field>
          <Field label="Medium" htmlFor="medium">
            <Input name="medium" type="number" min={0} defaultValue={values?.medium ?? 0} />
          </Field>
          <Field label="Hard" htmlFor="hard">
            <Input name="hard" type="number" min={0} defaultValue={values?.hard ?? 0} />
          </Field>
        </div>
        <input type="hidden" name="description" value={values?.description ?? ""} />
        {!readOnly && (
          <div className="flex justify-end">
            <SubmitButton size="sm" pendingText="Saving…">{submitLabel}</SubmitButton>
          </div>
        )}
      </fieldset>
    </form>
  );
}
