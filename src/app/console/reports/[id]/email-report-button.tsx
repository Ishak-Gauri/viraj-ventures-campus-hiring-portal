"use client";

import { useActionState } from "react";
import { Mail } from "lucide-react";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";

export function EmailReportButton({ action }: { action: (s: ActionState) => Promise<ActionState> }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <SubmitButton variant="outline" pendingText="Queuing…" className="h-10">
        <Mail className="h-4 w-4" /> E-mail report to team
      </SubmitButton>
      {(state.error || state.message) && (
        <span className={`max-w-xs text-right text-xs ${state.error ? "text-red-700" : "text-emerald-700"}`}>{state.error ?? state.message}</span>
      )}
    </form>
  );
}
