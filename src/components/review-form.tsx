"use client";

import { useActionState } from "react";
import { Field, FormAlert, Input, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Button } from "@/components/ui/button";
import type { ActionState } from "@/lib/action-state";

export function ReviewForm({
  action,
  maxMarks,
  aiScore,
  currentScore,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  maxMarks: number;
  aiScore: number | null;
  currentScore: number | null;
}) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
      <p className="text-sm font-semibold text-slate-900">Human review</p>
      {state.error && <FormAlert>{state.error}</FormAlert>}
      {state.message && <FormAlert tone="success">{state.message}</FormAlert>}
      <div className="grid gap-3 sm:grid-cols-[140px_1fr]">
        <Field label={`Score (0–${maxMarks})`} htmlFor="score">
          <Input name="score" type="number" min={0} max={maxMarks} step={0.25} defaultValue={currentScore ?? aiScore ?? ""} required />
        </Field>
        <Field label="Reason / comment" htmlFor="reason">
          <Textarea name="reason" rows={2} required minLength={3} placeholder="e.g. Agree with AI rationale / Missed credit for alternative approach" />
        </Field>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {aiScore != null && (
          <Button
            type="submit"
            variant="outline"
            size="sm"
            onClick={(e) => {
              const form = (e.currentTarget as HTMLButtonElement).form!;
              (form.elements.namedItem("score") as HTMLInputElement).value = String(aiScore);
              const reason = form.elements.namedItem("reason") as HTMLTextAreaElement;
              if (!reason.value.trim()) reason.value = "Accepted AI-proposed score after review.";
            }}
          >
            Accept AI score ({aiScore})
          </Button>
        )}
        <SubmitButton size="sm" pendingText="Saving…">Save reviewed score</SubmitButton>
      </div>
    </form>
  );
}
