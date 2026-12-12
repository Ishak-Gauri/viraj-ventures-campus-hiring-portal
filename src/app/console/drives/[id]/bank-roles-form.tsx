"use client";

import { useActionState, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { FormAlert } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";
import type { RoleItem } from "@/components/role-combobox";
import { RolePicker } from "../role-picker";

/**
 * Edit page: search role banks, set each test's size, and add the roles to the drive.
 * Roles already in the drive are shown as "In drive" and cannot be added twice.
 */
export function BankRolesForm({
  action,
  inDrive,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  /** Lower-case titles of the roles already in this drive */
  inDrive: string[];
}) {
  const [state, formAction] = useActionState(action, {});
  const [picked, setPicked] = useState<RoleItem[]>([]);
  // Added → clear the list (the roles now show in the drive's role list below).
  useEffect(() => {
    if (state.ok) setPicked([]);
  }, [state]);

  return (
    <form
      action={formAction}
      className="overflow-hidden rounded-lg border border-slate-200 bg-white"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 px-6 pb-3 pt-4">
        <p className="text-sm font-semibold text-slate-900">Add job roles from the role banks</p>
        <p className="text-xs text-slate-500">Each role gets its own test, built now if it does not have one.</p>
      </div>
      {(state.error || state.message) && (
        <div className="px-6 pb-3">
          {state.error && <FormAlert>{state.error}</FormAlert>}
          {state.message && <FormAlert tone="success">{state.message}</FormAlert>}
        </div>
      )}
      <RolePicker picked={picked} onChange={setPicked} taken={inDrive} durationName="durationMinutes" />
      {picked.length > 0 && (
        <div className="flex justify-end border-t border-slate-200 px-6 py-3">
          <SubmitButton pendingText="Adding…">
            <Plus className="h-4 w-4" aria-hidden /> Add {picked.length} role{picked.length === 1 ? "" : "s"} to drive
          </SubmitButton>
        </div>
      )}
    </form>
  );
}
