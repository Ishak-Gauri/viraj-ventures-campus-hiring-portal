"use client";

import { useActionState } from "react";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { createUser } from "./actions";

export function CreateUserForm() {
  const [state, action] = useActionState(createUser, {});
  return (
    <form action={action} className="space-y-4">
      {state.error && <FormAlert>{state.error}</FormAlert>}
      {state.message && (
        <FormAlert tone="success">
          <pre className="whitespace-pre-wrap font-sans">{state.message}</pre>
        </FormAlert>
      )}
      <Field label="Full name" htmlFor="u-name" required>
        <Input id="u-name" name="name" required />
      </Field>
      <Field label="Email" htmlFor="u-email" required>
        <Input id="u-email" name="email" type="email" required />
      </Field>
      <Field label="Role" htmlFor="u-role" required>
        <Select id="u-role" name="role" defaultValue="HR">
          <option value="HR">HR / Recruiter</option>
          <option value="EVALUATOR">Evaluator</option>
          <option value="ASSESSMENT_ADMIN">Assessment Admin</option>
          <option value="SYSTEM_ADMIN">System Admin</option>
        </Select>
      </Field>
      <SubmitButton className="w-full" pendingText="Creating…">Create user</SubmitButton>
    </form>
  );
}