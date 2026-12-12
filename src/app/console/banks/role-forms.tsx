"use client";

import { useActionState } from "react";
import { Checkbox, Field, FormAlert, Input } from "@/components/ui/form";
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
        <Input id="role-name" name="name" defaultValue={values?.name} required maxLength={120} placeholder="e.g. Full-stack Developer" />
      </Field>
      {values && <Checkbox name="active" defaultChecked={values.active} label="Active (shown when creating questions and assessments)" />}
      <SubmitButton pendingText="Saving…">{submitLabel}</SubmitButton>
    </form>
  );
}
