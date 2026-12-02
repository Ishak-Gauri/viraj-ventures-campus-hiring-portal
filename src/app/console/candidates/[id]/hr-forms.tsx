"use client";

import { useActionState, useRef, useEffect, useState } from "react";
import { Field, FormAlert, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";

export function DecisionForm({ action, current, disabled }: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; current: string; disabled?: boolean }) {
  const [state, formAction] = useActionState(action, {});
  const [value, setValue] = useState(current);
  useEffect(() => setValue(current), [current]);
  return (
    <form action={formAction} className="space-y-3">
      {state.error && <FormAlert>{state.error}</FormAlert>}
      {state.message && <FormAlert tone="success">{state.message}</FormAlert>}
      <fieldset disabled={disabled} className="space-y-3">
        <Field label="Final status" htmlFor="decision">
          <Select id="decision" name="decision" value={value} onChange={(e) => setValue(e.target.value)}>
            <option value="UNDECIDED">Undecided</option>
            <option value="SELECTED">Selected</option>
            <option value="CONDITIONALLY_SELECTED">Conditionally selected</option>
            <option value="ON_HOLD">On hold</option>
            <option value="REJECTED">Rejected</option>
          </Select>
        </Field>
        <Field label="Comment" htmlFor="comment" hint="Required for rejection. Stored in notes and the audit log.">
          <Textarea id="comment" name="comment" rows={2} />
        </Field>
        <SubmitButton className="w-full" pendingText="Saving…">Record decision</SubmitButton>
      </fieldset>
    </form>
  );
}

export function NoteForm({ action }: { action: (s: ActionState, fd: FormData) => Promise<ActionState> }) {
  const [state, formAction] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={formAction} className="space-y-2">
      {state.error && <FormAlert>{state.error}</FormAlert>}
      <Textarea name="body" rows={2} placeholder="Add an internal note…" aria-label="Note" />
      <div className="flex justify-end">
        <SubmitButton size="sm" variant="outline">Add note</SubmitButton>
      </div>
    </form>
  );
}
