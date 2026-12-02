"use client";

import { useActionState } from "react";
import { KeyRound } from "lucide-react";
import { ConfirmSubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";

export function ResetPasswordButton({ action, name }: { action: (s: ActionState) => Promise<ActionState>; name: string }) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="flex flex-col items-start gap-1">
      <ConfirmSubmitButton size="sm" variant="ghost" className="h-9 border border-slate-200" message={`Reset password for ${name}? A new temporary password will be shown here.`}>
        <KeyRound className="h-4 w-4" /> Reset password
      </ConfirmSubmitButton>
      {state.message && (
        <span className="w-full select-all break-all rounded-md bg-brand-50 px-2 py-1 font-mono text-xs text-brand-900 ring-1 ring-brand-200">{state.message}</span>
      )}
    </form>
  );
}
