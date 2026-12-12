"use client";

import { useActionState, useState } from "react";
import { QuestionPicker } from "./question-picker";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Checkbox, Field, FormAlert, Input, Textarea } from "@/components/ui/form";
import { RoleCombobox } from "@/components/role-combobox";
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
  initialRole = null,
  withPicker = false,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  values?: AssessmentValues;
  readOnly?: boolean;
  submitLabel?: string;
  /** The job role picked when the form opens (edit, or "New test" from a role bank) */
  initialRole?: { id: string; name: string } | null;
  /** New test paper: let the user tick existing questions from the role bank. */
  withPicker?: boolean;
}) {
  const [state, formAction] = useActionState(action, {});
  const [role, setRole] = useState<{ id: string; name: string } | null>(initialRole);
  const roleId = role?.id ?? "";
  const f = state.fields ?? {};
  return (
    <form action={formAction}>
      <fieldset disabled={readOnly} className="space-y-6">
        {readOnly && <FormAlert tone="info">Read-only: this version is published. Make a new version to change it.</FormAlert>}
        {state.error && <FormAlert>{state.error}</FormAlert>}
        {state.message && <FormAlert tone="success">{state.message}</FormAlert>}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title="1. Basic details" description="Which job role this test is for and what it is called." />
            <CardBody className="space-y-5">
              <Field label="Job role (question bank)" htmlFor="jobRoleId" required error={f.jobRoleId} hint="The test can only use questions from this role's bank.">
                <RoleCombobox
                  id="jobRoleId"
                  name="jobRoleId"
                  required
                  value={role}
                  invalid={!!f.jobRoleId}
                  includeInactive={!!values}
                  placeholder="Search job role, e.g. QA Engineer"
                  onPick={(r) => setRole({ id: r.id, name: r.name })}
                  onClear={readOnly ? undefined : () => setRole(null)}
                />
              </Field>
              <Field label="Test name" htmlFor="title" required error={f.title} hint="Must be unique across all test papers, e.g. QA Engineer — Campus Round 1, 2027.">
                <Input id="title" name="title" defaultValue={values?.title} required maxLength={160} placeholder="e.g. QA Engineer — Campus Round 1, 2027" />
              </Field>
              <Field label="Note for staff (not shown to students)" htmlFor="description">
                <Textarea id="description" name="description" rows={3} defaultValue={values?.description} />
              </Field>
              <Field label="Extra instructions for students" htmlFor="instructions" hint="Shown before the test starts, after the standard rules.">
                <Textarea id="instructions" name="instructions" rows={4} defaultValue={values?.instructions} />
              </Field>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="2. Time and marks" description="How long the test is and what score is needed to pass." />
            <CardBody className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Test time (minutes)" htmlFor="durationMinutes" required error={f.durationMinutes}>
                  <Input id="durationMinutes" name="durationMinutes" type="number" min={1} max={600} defaultValue={values?.durationMinutes ?? 60} required />
                </Field>
                <Field label="Pass mark (%)" htmlFor="passPercentage" required error={f.passPercentage}>
                  <Input id="passPercentage" name="passPercentage" type="number" min={0} max={100} step={0.5} defaultValue={values?.passPercentage ?? 60} required />
                </Field>
                <Field label="Conditional pass (%)" htmlFor="conditionalPercentage" hint="Optional" error={f.conditionalPercentage}>
                  <Input id="conditionalPercentage" name="conditionalPercentage" type="number" min={0} max={100} step={0.5} defaultValue={values?.conditionalPercentage ?? ""} />
                </Field>
              </div>
              <p className="-mt-2 text-xs text-slate-500">
                Score ≥ pass mark = <b>Qualified</b>. Between conditional pass and pass mark = <b>Conditionally selected</b>. Below = <b>Not qualified</b>.
              </p>
              <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
                <Checkbox name="shuffleQuestions" defaultChecked={values?.shuffleQuestions ?? true} label="Mix up question order for each student" />
                <Checkbox name="shuffleOptions" defaultChecked={values?.shuffleOptions ?? true} label="Mix up answer options (A/B/C/D) for each student" />
                <Checkbox name="negativeMarking" defaultChecked={values?.negativeMarking} label="Cut marks for wrong answers (negative marking)" />
                <Checkbox name="useSectionWeightage" defaultChecked={values?.useSectionWeightage} label="Use section weightage when deciding pass / fail" />
              </div>
            </CardBody>
          </Card>
        </div>
        {withPicker && !readOnly && (
          <Card>
            <CardHeader
              title="3. Questions (optional)"
              description="Already have questions in this role's bank? Tick the ones you want in this test. Or skip this and add questions (also with AI) on the next page."
            />
            <CardBody>
              <QuestionPicker roleId={roleId} />
            </CardBody>
          </Card>
        )}
        {!readOnly && (
          <div className="flex justify-end">
            <SubmitButton pendingText="Saving…">{submitLabel}</SubmitButton>
          </div>
        )}
      </fieldset>
    </form>
  );
}
