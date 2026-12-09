"use client";

import { useState } from "react";
import { Shuffle } from "lucide-react";
import {
  MIN_TOTAL,
  SECTION_TITLES,
  autoSplit,
  sameCounts,
  totalOf,
  type SectionCounts,
} from "@/lib/role-test-counts";

type Key = keyof SectionCounts;
const KEYS: Key[] = ["core", "aptitude", "written"];

/**
 * "How many questions?" for ONE role: a total, and how many come from each part of the test
 * (role knowledge / aptitude / written answer). Changing the total splits it automatically; changing a
 * part changes the total. The numbers are sent with the form under the given field names.
 *
 *  pools    – how many usable questions the bank has for each part (the maximum for each box)
 *  initial  – starting numbers
 *  standard – the role's existing standard test, if it has one (to tell the admin when a separate test will be made)
 */
export function QuestionCountFields({
  pools,
  initial,
  names,
  idPrefix,
  standard,
  roleName,
  standardLabel,
}: {
  pools: SectionCounts;
  initial: SectionCounts;
  names: Record<Key, string>;
  idPrefix: string;
  standard?: SectionCounts | null;
  roleName?: string;
  /** Replaces "The standard <role> test" in the note, e.g. "The current test" on the edit screen. */
  standardLabel?: string;
}) {
  const [vals, setVals] = useState<Record<Key, string>>({
    core: String(initial.core),
    aptitude: String(initial.aptitude),
    written: String(initial.written),
  });
  const num = (k: Key) => Math.max(0, Math.round(Number(vals[k])) || 0);
  const counts: SectionCounts = {
    core: num("core"),
    aptitude: num("aptitude"),
    written: num("written"),
  };
  const total = totalOf(counts);
  const maxTotal = totalOf(pools);
  const clampKey = (k: Key) =>
    setVals((v) => ({ ...v, [k]: String(Math.min(pools[k], num(k))) }));
  const differs = !!standard && !sameCounts(counts, standard);

  return (
    <div className="space-y-2.5 text-xs text-slate-600">
      <label
        className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-800"
        htmlFor={`${idPrefix}-total`}
      >
        Total questions in the test
        <input
          id={`${idPrefix}-total`}
          type="number"
          inputMode="numeric"
          min={MIN_TOTAL}
          max={maxTotal}
          value={String(total)}
          onChange={(e) => {
            const s = autoSplit(Number(e.target.value), pools);
            setVals({
              core: String(s.core),
              aptitude: String(s.aptitude),
              written: String(s.written),
            });
          }}
          className="h-9 w-20 rounded-md border border-slate-300 bg-white px-2 text-right text-sm"
        />
        <span className="text-xs font-normal text-slate-500">
          (bank has {maxTotal} in all)
        </span>
      </label>

      <div className="space-y-1.5 rounded-lg border border-slate-200 bg-white/70 p-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          How many from each part
        </p>
        {KEYS.map((k) => (
          <div key={k} className="flex items-center justify-between gap-3">
            <label
              htmlFor={`${idPrefix}-${k}`}
              className="text-sm text-slate-700"
            >
              {SECTION_TITLES[k]}
              <span className="ml-1.5 text-xs text-slate-400">
                of {pools[k]} in bank
              </span>
            </label>
            <input
              id={`${idPrefix}-${k}`}
              name={names[k]}
              type="number"
              inputMode="numeric"
              min={0}
              max={pools[k]}
              value={vals[k]}
              readOnly={pools[k] === 0}
              onChange={(e) => setVals((v) => ({ ...v, [k]: e.target.value }))}
              onBlur={() => clampKey(k)}
              className="h-9 w-20 rounded-md border border-slate-300 bg-white px-2 text-right text-sm read-only:bg-slate-100 read-only:text-slate-400"
            />
          </div>
        ))}
      </div>

      <p className="flex items-start gap-1.5">
        <Shuffle
          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-700"
          aria-hidden
        />
        <span>
          Every candidate gets{" "}
          <b className="text-slate-900">{total} question(s)</b>, picked at
          random from the bank for each part. The mix and the order are
          different for each candidate.
        </span>
      </p>

      {differs && (
        <p className="font-medium text-amber-700">
          {standardLabel ??
            (roleName
              ? `The standard ${roleName} test`
              : "The standard test")}{" "}
          has{" "}
          {standard
            ? `${totalOf(standard)} questions (${standard.core}+${standard.aptitude}+${standard.written})`
            : ""}
          . A separate {total}-question test will be made for this drive; the
          existing test stays as it is.
        </p>
      )}
      {total < MIN_TOTAL && (
        <p className="font-medium text-red-700">
          A test needs at least {MIN_TOTAL} questions in total.
        </p>
      )}
      {counts.core < 1 && (
        <p className="font-medium text-red-700">
          “{SECTION_TITLES.core}” needs at least 1 question.
        </p>
      )}
    </div>
  );
}
