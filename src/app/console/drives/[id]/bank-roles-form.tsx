"use client";

import { useActionState } from "react";
import { Sparkles } from "lucide-react";
import { FormAlert } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";

export interface BankRole {
  id: string;
  name: string;
  approved: number;
  liveTest: string | null;
  inDrive: boolean;
}

/** Tick roles from the role banks → each gets its published test (auto-built if missing) and is added to the drive. */
export function BankRolesForm({ action, roles }: { action: (s: ActionState, fd: FormData) => Promise<ActionState>; roles: BankRole[] }) {
  const [state, formAction] = useActionState(action, {});
  if (!roles.length) return <p className="text-sm text-slate-500">No role banks yet — create them under Role banks.</p>;
  return (
    <form action={formAction} className="space-y-3">
      {state.error && <FormAlert>{state.error}</FormAlert>}
      {state.message && <FormAlert tone="success">{state.message}</FormAlert>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {roles.map((r) => (
          <label
            key={r.id}
            className={
              r.inDrive
                ? "flex cursor-not-allowed items-start gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3"
                : "flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 hover:border-brand-400"
            }
          >
            <input type="checkbox" name="jobRoleIds" value={r.id} disabled={r.inDrive} defaultChecked={false} className="mt-1 h-4 w-4 accent-brand-600" />
            <span className="min-w-0">
              <span className="block break-words text-sm font-semibold text-slate-900">{r.name}</span>
              <span className="block text-xs text-slate-500">{r.approved} approved question(s)</span>
              <span className={r.inDrive ? "block text-xs font-medium text-emerald-700" : r.liveTest ? "block text-xs text-slate-600" : "block text-xs text-amber-700"}>
                {r.inDrive ? "Already in this drive" : r.liveTest ? `Test: ${r.liveTest}` : "No published test — will be built automatically"}
              </span>
            </span>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">
          Auto-built test: Role knowledge (up to 20) + Aptitude &amp; reasoning (up to 5) + 1 written answer, randomly drawn per candidate. Edit it later under Assessments.
        </p>
        <SubmitButton pendingText="Adding roles…">
          <Sparkles className="h-4 w-4" /> Add selected roles
        </SubmitButton>
      </div>
    </form>
  );
}
