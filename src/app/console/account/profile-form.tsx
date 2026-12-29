"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Field, FormAlert, Input } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { updateOwnProfile } from "./actions";

export function ProfileForm({ name, email }: { name: string; email: string }) {
  const [state, action] = useActionState(updateOwnProfile, {});
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={action} className="space-y-4">
      {state.error && <FormAlert>{state.error}</FormAlert>}

      {state.message && <FormAlert tone="success">{state.message}</FormAlert>}

      <Field label="Full name" htmlFor="p-name" required>
        <Input
          id="p-name"
          name="name"
          defaultValue={name}
          required
          minLength={2}
          maxLength={120}
        />
      </Field>

      <Field
        label="Sign-in email"
        htmlFor="p-email"
        required
        hint="You will use this email to sign in."
      >
        <Input
          id="p-email"
          name="email"
          type="email"
          defaultValue={email}
          required
        />
      </Field>

      <Field
        label="Current password"
        htmlFor="p-current"
        required
        hint="Needed to confirm it is you."
      >
        <div className="relative">
          <Input
            id="p-current"
            name="current"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            className="pr-11 [&::-ms-reveal]:hidden [&::-ms-clear]:hidden"
          />

          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
      </Field>

      <SubmitButton pendingText="Saving…">Save details</SubmitButton>
    </form>
  );
}
