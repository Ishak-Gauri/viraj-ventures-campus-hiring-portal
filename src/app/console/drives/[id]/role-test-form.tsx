"use client";

import { useActionState } from "react";
import { FormAlert } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";
import type { SectionCounts } from "@/lib/role-test-counts";
import { QuestionCountFields } from "../question-count-fields";
import { updateRoleTest } from "../actions";

/** Edit how many questions one role's test has in this drive (total + per part). */
export function RoleTestForm({
  driveId,
  driveRoleId,
  roleName,
  testTitle,
  pools,
  current,
  locked,
}: {
  driveId: string;
  driveRoleId: string;
  roleName: string;
  testTitle: string;
  pools: SectionCounts;
  current: SectionCounts;
  /** Candidates have already registered for this role, so the test can no longer be changed. */
  locked: number;
}) {
  const [state, action] = useActionState<ActionState, FormData>(
    updateRoleTest.bind(null, driveId, driveRoleId),
    {},
  );
  return (
    <details className="group mt-3 rounded-lg border border-slate-200 bg-white">
      <summary className="cursor-pointer list-none px-3 py-2 text-sm font-medium text-brand-700 marker:hidden hover:bg-slate-50">
        <span className="mr-1.5 inline-block transition group-open:rotate-90">
          ›
        </span>
        Change number of questions
        <span className="ml-2 text-xs font-normal text-slate-500">
          Test: {testTitle}
        </span>
      </summary>
      <div className="border-t border-slate-100 p-3">
        {locked > 0 ? (
          <p className="text-sm text-slate-600">
            {locked} candidate(s) have already registered for {roleName}, so its
            test can no longer be changed.
          </p>
        ) : (
          <form action={action} className="space-y-3">
            {state.error && <FormAlert>{state.error}</FormAlert>}
            {state.ok && state.message && (
              <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                {state.message}
              </p>
            )}
            <QuestionCountFields
              pools={pools}
              initial={current}
              names={{ core: "core", aptitude: "aptitude", written: "written" }}
              idPrefix={`edit-${driveRoleId}`}
              standard={current}
              roleName={roleName}
              standardLabel="The current test"
            />
            <label className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
              Test time for a new test
              <input
                name="durationMinutes"
                type="number"
                min={5}
                max={600}
                placeholder="auto"
                className="h-9 w-24 rounded-md border border-slate-300 px-2 text-right text-sm"
              />
              minutes{" "}
              <span className="text-xs text-slate-500">
                (leave empty to set it automatically)
              </span>
            </label>
            <SubmitButton pendingText="Saving…">Save questions</SubmitButton>
          </form>
        )}
      </div>
    </details>
  );
}
