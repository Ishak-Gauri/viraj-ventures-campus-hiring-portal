"use client";

import { useActionState } from "react";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { PasswordInput } from "@/components/ui/password-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateOwnProfile } from "./actions";

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const [state, action] = useActionState(updateOwnProfile, {});
  return (
    <form action={action} className="space-y-4">
      {state.error && <FormAlert>{state.error}</FormAlert>}
      {state.message && <FormAlert tone="success">{state.message}</FormAlert>}
      <Field label="Full name" htmlFor="p-name" required>
        <Input id="p-name" name="name" defaultValue={name} required minLength={2} maxLength={120} />
      </Field>
      <Field label="Sign-in email" htmlFor="p-email" required hint="You will use this email to sign in.">
        <Input id="p-email" name="email" type="email" defaultValue={email} required />
      </Field>
      <Field label="Current password" htmlFor="p-current" required hint="Needed to confirm it is you.">
        <PasswordInput id="p-current" name="current" autoComplete="current-password" required />
      </Field>
      <SubmitButton pendingText="Saving…">Save details</SubmitButton>
    </form>
  );
}
