"use client";

import { useActionState } from "react";
import { Checkbox, Field, FormAlert, Input, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";

export function RoleForm({
  action,
  values,
  submitLabel = "Create role bank",
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  values?: { name: string; description: string; active: boolean };
  submitLabel?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-4">
      {state.error && <FormAlert>{state.error}</FormAlert>}
      {state.message && <FormAlert tone="success">{state.message}</FormAlert>}
      <Field label="Job role name" htmlFor="role-name" required>
        <Input id="role-name" name="name" defaultValue={values?.name} required placeholder="e.g. Full-stack Developer" />
      </Field>
      <Field label="Description (used by AI as context)" htmlFor="role-desc" hint="Skills, level and responsibilities — helps AI write relevant questions.">
        <Textarea id="role-desc" name="description" rows={3} defaultValue={values?.description} placeholder="Fresher. React, Node.js/Express, PostgreSQL, REST APIs, Git." />
      </Field>
      {values && <Checkbox name="active" defaultChecked={values.active} label="Active (shown when creating questions and assessments)" />}
      <SubmitButton pendingText="Saving…">{submitLabel}</SubmitButton>
    </form>
  );
}
