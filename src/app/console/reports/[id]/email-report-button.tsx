"use client";

import { useActionState, useEffect, useState } from "react";
import { Mail, X } from "lucide-react";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";
import { cn } from "@/lib/utils";

/**
 * "E-mail report to team" button.
 * The result message floats under the button (position: absolute) instead of sitting in the layout,
 * so it can never change the height of the button row — Scoreboard, E-mail report and Download Excel stay in one line.
 * It closes by itself after 8 seconds, or with the × button.
 */
export function EmailReportButton({
  action,
}: {
  action: (s: ActionState) => Promise<ActionState>;
}) {
  const [state, formAction] = useActionState(action, {});
  const [hidden, setHidden] = useState(false);
  const text = state.error ?? state.message;

  // Every new result shows the message again, then hides it after 8 s.
  useEffect(() => {
    if (!text) return;
    setHidden(false);
    const t = setTimeout(() => setHidden(true), 8000);
    return () => clearTimeout(t);
  }, [state, text]);

  return (
    <form action={formAction} className="relative flex">
      <SubmitButton variant="outline" pendingText="Queuing…" className="h-10">
        <Mail className="h-4 w-4" /> E-mail report to team
      </SubmitButton>
      {text && !hidden && (
        <div
          role={state.error ? "alert" : "status"}
          className={cn(
            "absolute right-0 top-full z-20 mt-2 w-72 max-w-[80vw] rounded-lg border px-3 py-2 text-left text-xs leading-snug shadow-lg",
            state.error
              ? "border-red-200 bg-red-50 text-red-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800",
          )}
        >
          <div className="flex items-start gap-2">
            <span className="min-w-0 flex-1">{text}</span>
            <button
              type="button"
              onClick={() => setHidden(true)}
              aria-label="Dismiss message"
              className="-mr-1 -mt-0.5 shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
        </div>
      )}
    </form>
  );
}
