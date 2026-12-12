"use client";

import Link from "next/link";
import {
  DEFAULT_TOTAL,
  MIN_TOTAL,
  autoSplit,
  totalOf,
  type SectionCounts,
} from "@/lib/role-test-counts";
import { QuestionCountFields } from "./question-count-fields";

export interface RoleOption {
  id: string;
  name: string;
  approved: number;
  liveTest: string | null;
  /** How many usable questions the role's bank has for each part of a test (role knowledge / aptitude / written). */
  pools: SectionCounts;
  /** The standard live test's numbers per part, when they can be read from it. */
  liveCounts?: SectionCounts | null;
  /** Total questions each candidate gets in the standard live test. */
  liveQuestions?: number | null;
}

/**
 * Job roles for a new drive, as a table: tick the roles you are hiring for. Each ticked role opens a row
 * where the admin sets how many questions its test has and how many come from each part.
 * Controlled: the drive form keeps the ticked ids, so "Who can apply" can show one experience row per role.
 */
export function RolePicker({
  roles,
  picked,
  onChange,
}: {
  roles: RoleOption[];
  picked: string[];
  onChange: (ids: string[]) => void;
}) {
  if (!roles.length)
    return (
      <p className="px-6 py-5 text-sm text-slate-600">
        No job roles yet.{" "}
        <Link href="/console/banks" className="font-medium text-brand-700 hover:underline">
          Create a role question bank
        </Link>{" "}
        first, or choose one common test below.
      </p>
    );
  const all = picked.length === roles.length;
  const some = picked.length > 0 && !all;

  return (
    <div>
      {/* Head row */}
      <div className="grid grid-cols-[3rem_minmax(0,1fr)_8rem] items-center border-y border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500 sm:grid-cols-[3rem_minmax(0,1fr)_9rem_minmax(0,1.2fr)]">
        <label className="flex justify-center py-2.5">
          <input
            type="checkbox"
            checked={all}
            ref={(el) => {
              if (el) el.indeterminate = some;
            }}
            onChange={() => onChange(all ? [] : roles.map((r) => r.id))}
            aria-label={all ? "Clear all roles" : "Select all roles"}
            className="h-4 w-4 accent-brand-700"
          />
        </label>
        <span className="py-2.5">Job role</span>
        <span className="py-2.5 text-right sm:text-left">Question bank</span>
        <span className="hidden py-2.5 pr-6 sm:block">Test</span>
      </div>

      <ul className="divide-y divide-slate-200">
        {roles.map((r) => {
          const on = picked.includes(r.id);
          const bankTotal = totalOf(r.pools);
          const tooFew = bankTotal < MIN_TOTAL || r.pools.core < 1;
          // Starting numbers: the standard test's own numbers, else a sensible split (never more than the bank has).
          const initial = r.liveCounts ?? autoSplit(r.liveQuestions ?? DEFAULT_TOTAL, r.pools);
          return (
            <li key={r.id} className={on ? "bg-brand-50/50" : undefined}>
              <label
                className={`grid cursor-pointer grid-cols-[3rem_minmax(0,1fr)_8rem] items-center text-sm transition-colors sm:grid-cols-[3rem_minmax(0,1fr)_9rem_minmax(0,1.2fr)] ${on ? "" : "hover:bg-slate-50"}`}
              >
                <span className="flex justify-center py-3.5">
                  <input
                    type="checkbox"
                    name="jobRoleIds"
                    value={r.id}
                    checked={on}
                    onChange={(e) => onChange(e.target.checked ? [...picked, r.id] : picked.filter((x) => x !== r.id))}
                    className="h-4 w-4 accent-brand-700"
                  />
                </span>
                <span className="min-w-0 py-3.5 pr-3">
                  <span className="block break-words font-medium text-slate-900">{r.name}</span>
                  <span className={`block text-xs sm:hidden ${r.liveTest ? "text-slate-500" : "text-amber-700"}`}>
                    {r.liveTest ? r.liveTest : "Test will be created on save"}
                  </span>
                </span>
                <span className="py-3.5 pr-4 text-right tabular-nums text-slate-700 sm:text-left">
                  {r.approved} <span className="text-xs text-slate-500">approved</span>
                </span>
                <span className="hidden min-w-0 py-3.5 pr-6 sm:block">
                  {r.liveTest ? (
                    <span className="block truncate text-slate-700" title={r.liveTest}>
                      {r.liveTest}
                      {r.liveQuestions ? <span className="text-slate-500"> · {r.liveQuestions} questions</span> : null}
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                      Created on save
                    </span>
                  )}
                </span>
              </label>

              {/* Ticked: how many questions, and from which part of the bank */}
              {on && (
                <div className="border-t border-brand-200/70 px-4 pb-4 pt-3 sm:pl-12 sm:pr-6">
                  {tooFew ? (
                    <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                      This bank does not have enough approved questions for a test (at least {MIN_TOTAL}, including role-knowledge
                      questions). Add or approve questions first.
                    </p>
                  ) : (
                    <div className="max-w-2xl">
                    <QuestionCountFields
                      pools={r.pools}
                      initial={initial}
                      names={{
                        core: `roleCore_${r.id}`,
                        aptitude: `roleApt_${r.id}`,
                        written: `roleWritten_${r.id}`,
                      }}
                      idPrefix={`rq-${r.id}`}
                      standard={r.liveCounts ?? null}
                      roleName={r.name}
                    />
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {picked.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-slate-200 bg-slate-50/60 px-6 py-3.5 text-sm text-slate-700">
          <label htmlFor="roleDurationMinutes" className="font-medium">
            Duration for new tests
          </label>
          <span className="inline-flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
            <input
              id="roleDurationMinutes"
              name="roleDurationMinutes"
              type="number"
              min={5}
              max={600}
              placeholder="Auto"
              className="h-9 w-20 border-0 px-2.5 text-right text-sm focus:outline-none"
            />
            <span className="border-l border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-500">min</span>
          </span>
          <span className="text-xs text-slate-500">Leave blank to size it from the number of questions.</span>
        </div>
      )}
    </div>
  );
}
