"use client";

import { useActionState, useState } from "react";
import { PenLine, Settings2, Trash2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Checkbox, Field, FormAlert, Input } from "@/components/ui/form";
import { ConfirmSubmitButton, SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";

export function RoleForm({
  action,
  values,
  submitLabel = "Create role bank",
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  values?: { name: string; description: string; active: boolean };
  submitLabel?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  return (
    <form action={formAction} className="space-y-4">
      {state.error && <FormAlert>{state.error}</FormAlert>}
      {state.message && <FormAlert tone="success">{state.message}</FormAlert>}
      <Field label="Job role name" htmlFor="role-name" required>
        <Input id="role-name" name="name" defaultValue={values?.name} required maxLength={120} placeholder="e.g. Full-stack Developer" />
      </Field>
      {values && <Checkbox name="active" defaultChecked={values.active} label="Active (shown when creating questions and assessments)" />}
      <SubmitButton pendingText="Saving…">{submitLabel}</SubmitButton>
    </form>
  );
}

/** Header button on a role bank: rename, switch active, and (only when the bank is empty) delete it. */
export function RoleSettingsButton({
  action,
  deleteAction,
  values,
  canDelete,
  compact = false,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  /** Leave out to hide the delete part (e.g. in the list, which has its own delete icon) */
  deleteAction?: () => Promise<void>;
  values: { name: string; active: boolean };
  canDelete?: boolean;
  /** Icon-only trigger for table rows */
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {compact ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="grid h-8 w-8 place-items-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
          title="Rename or change status"
          aria-label={`Edit ${values.name}`}
        >
          <PenLine className="h-4 w-4" />
        </button>
      ) : (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
      >
        <Settings2 className="h-4 w-4" aria-hidden /> Edit role bank
      </button>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Edit role bank" size="sm">
        <RoleForm action={action} values={{ ...values, description: "" }} submitLabel="Save changes" />
        {deleteAction && (
        <div className="mt-5 border-t border-slate-200 pt-4">
          {canDelete ? (
            <form action={deleteAction}>
              <ConfirmSubmitButton variant="ghost" message={`Delete the empty role bank "${values.name}"?`}>
                <Trash2 className="h-4 w-4" aria-hidden /> Delete this role bank
              </ConfirmSubmitButton>
            </form>
          ) : (
            <p className="text-xs text-slate-500">
              A bank with questions or test papers can’t be deleted. Untick <b className="font-medium">Active</b> to hide it instead.
            </p>
          )}
        </div>
        )}
      </Modal>
    </>
  );
}
