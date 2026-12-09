"use client";

import { useState } from "react";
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

/** Pick one or more job roles for a drive. For each picked role the admin decides how many questions the test has and how many come from each part. */
export function RolePicker({ roles }: { roles: RoleOption[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  if (!roles.length)
    return (
      <p className="text-sm text-slate-500">
        No job roles yet.{" "}
        <Link
          href="/console/banks"
          className="font-medium text-brand-700 hover:underline"
        >
          Create role question banks
        </Link>{" "}
        first, or pick one common test above.
      </p>
    );
  const all = picked.length === roles.length;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-slate-600">
          {picked.length ? (
            <b className="text-slate-900">{picked.length} role(s) selected</b>
          ) : (
            "Select the roles you are hiring for in this drive (you can pick many)."
          )}
        </p>
        <button
          type="button"
          onClick={() => setPicked(all ? [] : roles.map((r) => r.id))}
          className="text-sm font-medium text-brand-700 hover:underline"
        >
          {all ? "Clear all" : "Select all"}
        </button>
      </div>
      <div className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {roles.map((r) => {
          const on = picked.includes(r.id);
          const hasTest = !!r.liveTest;
          const bankTotal = totalOf(r.pools);
          const tooFew = bankTotal < MIN_TOTAL || r.pools.core < 1;
          // Starting numbers: the standard test's own numbers, else a sensible split of 26 (never more than the bank has).
          const initial =
            r.liveCounts ??
            autoSplit(r.liveQuestions ?? DEFAULT_TOTAL, r.pools);
          return (
            <div
              key={r.id}
              className={
                on
                  ? "rounded-xl border-2 border-brand-500 bg-brand-50/60 p-3"
                  : "rounded-xl border-2 border-slate-200 bg-white p-3 hover:border-brand-300"
              }
            >
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  name="jobRoleIds"
                  value={r.id}
                  checked={on}
                  onChange={(e) =>
                    setPicked((p) =>
                      e.target.checked
                        ? [...p, r.id]
                        : p.filter((x) => x !== r.id),
                    )
                  }
                  className="mt-1 h-4 w-4 accent-brand-600"
                />
                <span className="min-w-0">
                  <span className="block break-words font-semibold text-slate-900">
                    {r.name}
                  </span>
                  <span className="block text-xs text-slate-500">
                    {r.approved} approved question(s) in the bank
                  </span>
                  <span
                    className={
                      hasTest
                        ? "block text-xs text-slate-600"
                        : "block text-xs text-amber-700"
                    }
                  >
                    {hasTest
                      ? `Test: ${r.liveTest}${r.liveQuestions ? ` · ${r.liveQuestions} questions` : ""}`
                      : "No test yet — one will be made automatically"}
                  </span>
                </span>
              </label>

              {/* The admin decides: total questions + how many from each part */}
              {on && (
                <div className="mt-3 border-t border-brand-200/70 pt-3">
                  {tooFew ? (
                    <p className="text-xs font-medium text-red-700">
                      This bank does not have enough approved questions to make
                      a test (it needs at least {MIN_TOTAL}, including
                      role-knowledge questions). Add or approve questions first.
                    </p>
                  ) : (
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
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {picked.length > 0 && (
        <label className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
          Test time for new tests
          <input
            name="roleDurationMinutes"
            type="number"
            min={5}
            max={600}
            placeholder="auto"
            className="h-9 w-24 rounded-md border border-slate-300 px-2 text-right text-sm"
            aria-label="Test time in minutes"
          />
          minutes{" "}
          <span className="text-xs text-slate-500">
            (leave empty to set it automatically)
          </span>
        </label>
      )}
    </div>
  );
}
