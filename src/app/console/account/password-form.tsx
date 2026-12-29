"use client";

import { useActionState } from "react";
import { Field, FormAlert } from "@/components/ui/form";
import { PasswordInput } from "@/components/ui/password-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { changeOwnPassword } from "./actions";

export function PasswordForm() {
  const [state, action] = useActionState(changeOwnPassword, {});
  return (
    <form action={action} className="space-y-4">
      {state.error && <FormAlert>{state.error}</FormAlert>}
      {state.message && <FormAlert tone="success">{state.message}</FormAlert>}
      <Field label="Current password" htmlFor="current">
        <PasswordInput id="current" name="current" autoComplete="current-password" required />
      </Field>
      <Field label="New password" htmlFor="next" hint="At least 10 characters, with upper- and lower-case letters and a number.">
        <PasswordInput id="next" name="next" autoComplete="new-password" required minLength={10} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm">
        <PasswordInput id="confirm" name="confirm" autoComplete="new-password" required minLength={10} />
      </Field>
      <SubmitButton pendingText="Saving…">Update password</SubmitButton>
    </form>
  );
}
