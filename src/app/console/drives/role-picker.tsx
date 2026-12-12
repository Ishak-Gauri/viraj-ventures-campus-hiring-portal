"use client";

import { Fragment, useState } from "react";
import Link from "next/link";
import {
  DEFAULT_TOTAL,
  MIN_TOTAL,
  autoSplit,
  totalOf,
  type SectionCounts,
} from "@/lib/role-test-counts";
import { QuestionCountFields } from "./question-count-fields";
import { MiniPager, ROWS_PER_PAGE } from "./list-table";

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
  const [page, setPage] = useState(1);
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
  const pages = Math.max(1, Math.ceil(roles.length / ROWS_PER_PAGE));
  const cur = Math.min(page, pages);
  // Rows on other pages stay in the form (only hidden), so ticked roles there are still saved.
  const onPage = (i: number) => Math.floor(i / ROWS_PER_PAGE) + 1 === cur;
  const cell = "border-slate-200 px-4 py-3 align-middle";

  return (
    <div>
      <div className="overflow-x-auto border-t border-slate-200">
        <table className="w-full min-w-[640px] border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 text-left text-xs font-semibold text-slate-500 [&>th]:border-b [&>th]:border-slate-200 [&>th:not(:last-child)]:border-r">
              <th scope="col" className="w-12 px-0 py-2.5 text-center">
                <input
                  type="checkbox"
                  checked={all}
                  ref={(el) => {
                    if (el) el.indeterminate = some;
                  }}
                  onChange={() => onChange(all ? [] : roles.map((r) => r.id))}
                  aria-label={all ? "Clear all roles" : "Select all roles"}
                  className="h-4 w-4 align-middle accent-brand-700"
                />
              </th>
              <th scope="col" className="w-14 px-3 py-2.5 text-center font-semibold">S.No</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">Job role</th>
              <th scope="col" className="w-36 px-4 py-2.5 text-right font-semibold">Approved questions</th>
              <th scope="col" className="px-4 py-2.5 font-semibold">Test</th>
            </tr>
          </thead>
          <tbody>
            {roles.map((r, i) => {
              const on = picked.includes(r.id);
              const bankTotal = totalOf(r.pools);
              const tooFew = bankTotal < MIN_TOTAL || r.pools.core < 1;
              // Starting numbers: the standard test's own numbers, else a sensible split (never more than the bank has).
              const initial = r.liveCounts ?? autoSplit(r.liveQuestions ?? DEFAULT_TOTAL, r.pools);
              const hide = onPage(i) ? "" : "hidden";
              const toggle = (checked: boolean) => onChange(checked ? [...picked, r.id] : picked.filter((x) => x !== r.id));
              return (
                <Fragment key={r.id}>
                  <tr
                    className={`${hide} cursor-pointer transition-colors [&>td]:border-b [&>td:not(:last-child)]:border-r ${on ? "bg-brand-50/60" : "hover:bg-slate-50"}`}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("input")) return;
                      toggle(!on);
                    }}
                  >
                    <td className={`${cell} px-0 text-center`}>
                      <input
                        type="checkbox"
                        name="jobRoleIds"
                        value={r.id}
                        checked={on}
                        onChange={(e) => toggle(e.target.checked)}
                        aria-label={`Hire for ${r.name}`}
                        className="h-4 w-4 align-middle accent-brand-700"
                      />
                    </td>
                    <td className={`${cell} px-3 text-center tabular-nums text-slate-500`}>{i + 1}</td>
                    <td className={`${cell} font-medium text-slate-900`}>{r.name}</td>
                    <td className={`${cell} text-right tabular-nums ${r.approved ? "text-slate-700" : "text-slate-400"}`}>{r.approved}</td>
                    <td className={cell}>
                      {r.liveTest ? (
                        <span className="text-slate-700">
                          {r.liveTest}
                          {r.liveQuestions ? <span className="text-slate-500"> · {r.liveQuestions} questions</span> : null}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                          Created on save
                        </span>
                      )}
                    </td>
                  </tr>

                  {/* Ticked: how many questions, and from which part of the bank */}
                  {on && (
                    <tr className={`${hide} bg-brand-50/40`}>
                      <td colSpan={5} className="border-b border-slate-200 px-4 pb-4 pt-3 sm:pl-[6.5rem] sm:pr-6">
                        {tooFew ? (
                          <p className="max-w-2xl rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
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
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <MiniPager page={cur} pages={pages} total={roles.length} onPage={setPage} noun="roles" />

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
