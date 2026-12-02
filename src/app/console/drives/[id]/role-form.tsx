"use client";

import { useActionState, useEffect, useRef } from "react";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";

export function RoleForm({
  action,
  assessments,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  assessments: { id: string; title: string; status: string; version: number; jobRole?: { name: string } | null }[];
}) {
  const [state, formAction] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={formAction} className="space-y-3">
      {state.error && <FormAlert>{state.error}</FormAlert>}
      {state.message && <FormAlert tone="success">{state.message}</FormAlert>}
      <div className="grid gap-3 md:grid-cols-[1fr_1fr_1.2fr_auto] md:items-end">
        <Field label="Role name" htmlFor="role-title" required>
          <Input id="role-title" name="title" placeholder="Software Engineer" required />
        </Field>
        <Field label="Short description" htmlFor="role-desc">
          <Input id="role-desc" name="description" placeholder="Freshers, B.Tech CSE/IT" />
        </Field>
        <Field label="Assessment for this role" htmlFor="role-assessment" required>
          <Select id="role-assessment" name="assessmentId" required defaultValue="">
            <option value="" disabled>Select assessment</option>
            {assessments.map((a) => (
              <option key={a.id} value={a.id}>
                {a.jobRole ? `[${a.jobRole.name}] ` : ""}{a.title} (v{a.version}, {a.status.toLowerCase()})
              </option>
            ))}
          </Select>
        </Field>
        <SubmitButton pendingText="Adding…">Add role</SubmitButton>
      </div>
    </form>
  );
}
