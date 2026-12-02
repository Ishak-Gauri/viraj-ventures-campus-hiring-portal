"use client";

import { useActionState } from "react";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { changeOwnPassword } from "../users/actions";

export function PasswordForm() {
  const [state, action] = useActionState(changeOwnPassword, {});
  return (
    <form action={action} className="space-y-4">
      {state.error && <FormAlert>{state.error}</FormAlert>}
      {state.message && <FormAlert tone="success">{state.message}</FormAlert>}
      <Field label="Current password" htmlFor="current">
        <Input id="current" name="current" type="password" autoComplete="current-password" required />
      </Field>
      <Field label="New password" htmlFor="next" hint="At least 10 characters, with upper- and lower-case letters and a number.">
        <Input id="next" name="next" type="password" autoComplete="new-password" required minLength={10} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm">
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={10} />
      </Field>
      <SubmitButton pendingText="Saving…">Update password</SubmitButton>
    </form>
  );
}
