"use client";

import { Fragment, useState } from "react";
import { Trash2 } from "lucide-react";
import { DEFAULT_TOTAL, MIN_TOTAL, autoSplit, totalOf } from "@/lib/role-test-counts";
import { RoleCombobox, type RoleItem } from "@/components/role-combobox";
import { QuestionCountFields } from "./question-count-fields";
import { MiniPager, ROWS_PER_PAGE } from "./list-table";

export type RoleOption = RoleItem;

/**
 * Job roles for a drive: search and add roles from a dropdown (works with 10,000+ role banks),
 * then set each role's test size in the table below. Controlled by the parent form.
 * Sends jobRoleIds, roleCore_<id> / roleApt_<id> / roleWritten_<id> and roleDurationMinutes.
 */
export function RolePicker({
  picked,
  onChange,
  taken = [],
  durationName = "roleDurationMinutes",
}: {
  picked: RoleItem[];
  onChange: (roles: RoleItem[]) => void;
  /** Lower-case names of roles already in the drive (edit page) */
  taken?: string[];
  durationName?: string;
}) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(picked.length / ROWS_PER_PAGE));
  const cur = Math.min(page, pages);
  // Rows on other pages stay in the form (only hidden), so their numbers are still sent.
  const onPage = (i: number) => Math.floor(i / ROWS_PER_PAGE) + 1 === cur;
  const cell = "border-slate-200 px-4 py-3 align-middle";

  return (
    <div>
      <div className="px-6 pb-4">
        <RoleCombobox
          details
          placeholder="Search and add a job role, e.g. Sales Executive"
          taken={[...picked.map((r) => r.id), ...taken]}
          takenLabel="Added"
          onPick={(r) => {
            const next = [...picked, r];
            onChange(next);
            setPage(Math.ceil(next.length / ROWS_PER_PAGE));
          }}
        />
      </div>

      {picked.length === 0 ? (
        <p className="border-t border-slate-200 bg-slate-50/60 px-6 py-5 text-sm text-slate-500">
          No job roles added. Search above to add the roles you are hiring for — or choose one test for everyone below.
        </p>
      ) : (
        <>
          <div className="overflow-x-auto border-t border-slate-200">
            <table className="w-full min-w-[640px] border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 text-left text-xs font-semibold text-slate-500 [&>th]:border-b [&>th]:border-slate-200 [&>th:not(:last-child)]:border-r">
                  <th scope="col" className="w-14 px-3 py-2.5 text-center font-semibold">S.No</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Job role</th>
                  <th scope="col" className="w-36 px-4 py-2.5 text-right font-semibold">Approved questions</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Test</th>
                  <th scope="col" className="w-20 px-3 py-2.5 text-center font-semibold">Remove</th>
                </tr>
              </thead>
              <tbody>
                {picked.map((r, i) => {
                  const tooFew = totalOf(r.pools) < MIN_TOTAL || r.pools.core < 1;
                  const initial = r.liveCounts ?? autoSplit(r.liveQuestions ?? DEFAULT_TOTAL, r.pools);
                  const hide = onPage(i) ? "" : "hidden";
                  return (
                    <Fragment key={r.id}>
                      <tr className={`${hide} bg-white [&>td]:border-b [&>td:not(:last-child)]:border-r`}>
                        <td className={`${cell} px-3 text-center tabular-nums text-slate-500`}>
                          {i + 1}
                          <input type="hidden" name="jobRoleIds" value={r.id} />
                        </td>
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
                        <td className={`${cell} px-3 text-center`}>
                          <button
                            type="button"
                            onClick={() => onChange(picked.filter((x) => x.id !== r.id))}
                            className="inline-grid h-8 w-8 place-items-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                            aria-label={`Remove ${r.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                      {/* How many questions, and from which part of the bank */}
                      <tr className={`${hide} bg-slate-50/50`}>
                        <td colSpan={5} className="border-b border-slate-200 px-4 pb-4 pt-3 sm:pl-[4.5rem] sm:pr-6">
                          {tooFew ? (
                            <p className="max-w-2xl rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                              This bank does not have enough approved questions for a test (at least {MIN_TOTAL}, including role-knowledge
                              questions). Add or approve questions first, or remove this role.
                            </p>
                          ) : (
                            <div className="max-w-2xl">
                              <QuestionCountFields
                                pools={r.pools}
                                initial={initial}
                                names={{ core: `roleCore_${r.id}`, aptitude: `roleApt_${r.id}`, written: `roleWritten_${r.id}` }}
                                idPrefix={`rq-${r.id}`}
                                standard={r.liveCounts ?? null}
                                roleName={r.name}
                              />
                            </div>
                          )}
                        </td>
                      </tr>
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          <MiniPager page={cur} pages={pages} total={picked.length} onPage={setPage} noun="roles" />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-slate-200 bg-slate-50/60 px-6 py-3.5 text-sm text-slate-700">
            <label htmlFor={durationName} className="font-medium">
              Duration for new tests
            </label>
            <span className="inline-flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
              <input id={durationName} name={durationName} type="number" min={5} max={600} placeholder="Auto" className="h-9 w-20 border-0 px-2.5 text-right text-sm focus:outline-none" />
              <span className="border-l border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-500">min</span>
            </span>
            <span className="text-xs text-slate-500">Leave blank to size it from the number of questions.</span>
          </div>
        </>
      )}
    </div>
  );
}
