"use client";

import { useActionState, useState } from "react";
import { Sparkles } from "lucide-react";
import { FormAlert } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";
import {
  DEFAULT_TOTAL,
  MIN_TOTAL,
  autoSplit,
  totalOf,
  type SectionCounts,
} from "@/lib/role-test-counts";
import { QuestionCountFields } from "../question-count-fields";

export interface BankRole {
  id: string;
  name: string;
  approved: number;
  liveTest: string | null;
  inDrive: boolean;
  /** How many usable questions the role's bank has for each part of a test (role knowledge / aptitude / written). */
  pools: SectionCounts;
  /** The standard live test's numbers per part, when they can be read from it. */
  liveCounts?: SectionCounts | null;
  /** Total questions each candidate gets in the standard live test. */
  liveQuestions?: number | null;
}

/**
 * Tick roles from the role banks → each gets a test with the number of questions the admin chooses
 * (total + how many from each part) and is added to the drive.
 */
export function BankRolesForm({
  action,
  roles,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  roles: BankRole[];
}) {
  const [state, formAction] = useActionState(action, {});
  const [picked, setPicked] = useState<string[]>([]);
  if (!roles.length)
    return (
      <p className="text-sm text-slate-500">
        No role banks yet — create them under Role banks.
      </p>
    );
  const pickedRoles = roles.filter((r) => picked.includes(r.id) && !r.inDrive);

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
                : picked.includes(r.id)
                  ? "flex cursor-pointer items-start gap-3 rounded-lg border-2 border-brand-500 bg-brand-50/60 p-3"
                  : "flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-white p-3 hover:border-brand-400"
            }
          >
            <input
              type="checkbox"
              name="jobRoleIds"
              value={r.id}
              disabled={r.inDrive}
              checked={r.inDrive ? true : picked.includes(r.id)}
              onChange={(e) =>
                setPicked((p) =>
                  e.target.checked ? [...p, r.id] : p.filter((x) => x !== r.id),
                )
              }
              className="mt-1 h-4 w-4 accent-brand-600"
            />
            <span className="min-w-0">
              <span className="block break-words text-sm font-semibold text-slate-900">
                {r.name}
              </span>
              <span className="block text-xs text-slate-500">
                {r.approved} approved question(s) in the bank
              </span>
              <span
                className={
                  r.inDrive
                    ? "block text-xs font-medium text-emerald-700"
                    : r.liveTest
                      ? "block text-xs text-slate-600"
                      : "block text-xs text-amber-700"
                }
              >
                {r.inDrive
                  ? "Already in this drive"
                  : r.liveTest
                    ? `Test: ${r.liveTest}${r.liveQuestions ? ` · ${r.liveQuestions} questions` : ""}`
                    : "No published test — will be built automatically"}
              </span>
            </span>
          </label>
        ))}
      </div>

      {/* For every ticked role: the admin chooses the total and how many questions come from each part */}
      {pickedRoles.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-semibold text-slate-900">
            How many questions in each test?
          </p>
          <div className="grid items-start gap-3 lg:grid-cols-2 xl:grid-cols-3">
            {pickedRoles.map((r) => {
              const tooFew = totalOf(r.pools) < MIN_TOTAL || r.pools.core < 1;
              return (
                <div
                  key={r.id}
                  className="rounded-lg border border-brand-200 bg-white p-3"
                >
                  <p className="mb-2 text-sm font-semibold text-slate-900">
                    {r.name}
                  </p>
                  {tooFew ? (
                    <p className="text-xs font-medium text-red-700">
                      This bank does not have enough approved questions to make
                      a test (it needs at least {MIN_TOTAL}, including
                      role-knowledge questions). Add or approve questions first.
                    </p>
                  ) : (
                    <QuestionCountFields
                      pools={r.pools}
                      initial={
                        r.liveCounts ??
                        autoSplit(r.liveQuestions ?? DEFAULT_TOTAL, r.pools)
                      }
                      names={{
                        core: `roleCore_${r.id}`,
                        aptitude: `roleApt_${r.id}`,
                        written: `roleWritten_${r.id}`,
                      }}
                      idPrefix={`bq-${r.id}`}
                      standard={r.liveCounts ?? null}
                      roleName={r.name}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-slate-700">
          Test time
          <input
            name="durationMinutes"
            type="number"
            min={5}
            max={600}
            placeholder="auto"
            className="h-9 w-24 rounded-md border border-slate-300 px-2 text-right text-sm"
            aria-label="Test time in minutes"
          />
          minutes
        </label>
        <p className="max-w-xl text-xs text-slate-500">
          Tick a role, then choose how many questions its test has and how many
          come from each part. Every candidate gets that many, picked at random
          from the bank. Leave “Test time” empty to set it automatically. After
          a role is added you can change these numbers from its row below (until
          someone registers for it).
        </p>
        <SubmitButton pendingText="Adding roles…">
          <Sparkles className="h-4 w-4" /> Add selected roles
        </SubmitButton>
      </div>
    </form>
  );
}
