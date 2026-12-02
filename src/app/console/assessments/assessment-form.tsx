"use client";

import { useActionState } from "react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Checkbox, Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";

export interface AssessmentValues {
  jobRoleId: string;
  title: string;
  description: string;
  instructions: string;
  durationMinutes: number;
  passPercentage: number;
  conditionalPercentage: number | null;
  negativeMarking: boolean;
  useSectionWeightage: boolean;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
}

export function AssessmentForm({
  action,
  values,
  readOnly,
  submitLabel = "Save settings",
  roles,
  defaultRoleId,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  values?: AssessmentValues;
  readOnly?: boolean;
  submitLabel?: string;
  roles: { id: string; name: string }[];
  defaultRoleId?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const f = state.fields ?? {};
  return (
    <form action={formAction}>
      <Card>
        <CardHeader title="Settings" description={readOnly ? "Read-only: this version is published." : undefined} />
        <CardBody>
          <fieldset disabled={readOnly} className="space-y-5">
            {state.error && <FormAlert>{state.error}</FormAlert>}
            {state.message && <FormAlert tone="success">{state.message}</FormAlert>}
            <Field label="Job role (question bank)" htmlFor="jobRoleId" required error={f.jobRoleId} hint="Only questions from this role's bank can be used in this assessment.">
              <Select id="jobRoleId" name="jobRoleId" defaultValue={values?.jobRoleId ?? defaultRoleId ?? ""} required>
                <option value="" disabled>Select job role…</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </Select>
            </Field>
            <Field label="Title" htmlFor="title" required error={f.title}>
              <Input id="title" name="title" defaultValue={values?.title} required />
            </Field>
            <Field label="Description (internal)" htmlFor="description">
              <Textarea id="description" name="description" rows={2} defaultValue={values?.description} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Duration (minutes)" htmlFor="durationMinutes" required error={f.durationMinutes}>
                <Input id="durationMinutes" name="durationMinutes" type="number" min={1} max={600} defaultValue={values?.durationMinutes ?? 60} required />
              </Field>
              <Field label="Pass mark (%)" htmlFor="passPercentage" required error={f.passPercentage}>
                <Input id="passPercentage" name="passPercentage" type="number" min={0} max={100} step={0.5} defaultValue={values?.passPercentage ?? 60} required />
              </Field>
              <Field label="Conditional mark (%)" htmlFor="conditionalPercentage" hint="Optional lower band" error={f.conditionalPercentage}>
                <Input id="conditionalPercentage" name="conditionalPercentage" type="number" min={0} max={100} step={0.5} defaultValue={values?.conditionalPercentage ?? ""} />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Checkbox name="negativeMarking" defaultChecked={values?.negativeMarking} label="Negative marking for wrong objective answers" />
              <Checkbox name="useSectionWeightage" defaultChecked={values?.useSectionWeightage} label="Use section weightage for qualification" />
              <Checkbox name="shuffleQuestions" defaultChecked={values?.shuffleQuestions ?? true} label="Randomize question order per candidate" />
              <Checkbox name="shuffleOptions" defaultChecked={values?.shuffleOptions ?? true} label="Randomize option order (where safe)" />
            </div>
            <Field label="Candidate instructions (additional)" htmlFor="instructions" hint="Shown on the instructions page in addition to the standard rules.">
              <Textarea id="instructions" name="instructions" rows={4} defaultValue={values?.instructions} />
            </Field>
            {!readOnly && (
              <div className="flex justify-end">
                <SubmitButton pendingText="Saving…">{submitLabel}</SubmitButton>
              </div>
            )}
          </fieldset>
        </CardBody>
      </Card>
    </form>
  );
}
