"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { CheckSquare, FileDown, FileSpreadsheet, Loader2, Trash2 } from "lucide-react";
import { Select } from "@/components/ui/form";
import type { ActionState } from "@/lib/action-state";

/** Bulk actions for selected candidates: set decision or download selected as Excel. */
type Act = (s: ActionState, fd: FormData) => Promise<ActionState>;
const noop: Act = async () => ({});

export function BulkBar({
  action,
  canDecide,
  canExport,
  deleteAction,
  canDelete = false,
  total = 0,
  filters = {},
}: {
  action: Act;
  canDecide: boolean;
  canExport: boolean;
  deleteAction?: Act;
  canDelete?: boolean;
  /** Candidates matching the current filters (all pages). */
  total?: number;
  /** Current page filters — sent instead of ids when "select all matching" is on. */
  filters?: Record<string, string>;
}) {
  const [decState, formAction, pending] = useActionState(action, {});
  const [delState, delAction, delPending] = useActionState(deleteAction ?? noop, {});
  const [last, setLast] = useState<"dec" | "del">("dec");
  const state = last === "del" ? delState : decState;
  const [checked, setChecked] = useState(0);
  const [onPage, setOnPage] = useState(0);
  const [allMatching, setAllMatching] = useState(false);
  const [decision, setDecision] = useState("SELECTED");
  const ref = useRef<HTMLDivElement>(null);

  const boxes = () => [...(ref.current?.closest("form")?.querySelectorAll<HTMLInputElement>('input[type=checkbox][name="ids"]') ?? [])];
  const setAll = (on: boolean) => {
    boxes().forEach((b) => (b.checked = on));
    ref.current?.closest("form")?.dispatchEvent(new Event("change", { bubbles: true }));
  };

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const sync = () => {
      const all = [...form.querySelectorAll<HTMLInputElement>('input[type=checkbox][name="ids"]')];
      const n = all.filter((b) => b.checked).length;
      setOnPage(all.length);
      setChecked(n);
      if (n < all.length) setAllMatching(false); // unticking any row leaves "all matching" mode
    };
    form.addEventListener("change", sync);
    sync();
    return () => form.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (state.ok) {
      setAllMatching(false);
      setAll(false);
    }
  }, [decState, delState]); // eslint-disable-line react-hooks/exhaustive-deps

  const count = allMatching ? total : checked;
  const pageAllChecked = onPage > 0 && checked === onPage;

  return (
    <div ref={ref} className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
      {allMatching && (
        <>
          <input type="hidden" name="allMatching" value="1" />
          {Object.entries(filters).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
        </>
      )}
      <div className="min-w-0 space-y-1.5 text-sm text-slate-700">
        <div className="flex flex-wrap items-center gap-2">
          <CheckSquare className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
          <span className="whitespace-nowrap">
            <b className="tabular-nums">{count}</b> selected
          </span>
          {!pageAllChecked ? (
            <button type="button" onClick={() => setAll(true)} disabled={onPage === 0} className="whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-40">
              Select all on this page ({onPage})
            </button>
          ) : null}
          {count > 0 && (
            <button type="button" onClick={() => { setAllMatching(false); setAll(false); }} className="whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800">
              Clear
            </button>
          )}
        </div>
        {pageAllChecked && total > onPage && (
          <p className="text-xs text-slate-600">
            {allMatching ? (
              <>All <b>{total}</b> candidates matching the filters are selected (every page).</>
            ) : (
              <>
                All {onPage} on this page are selected.{" "}
                <button type="button" onClick={() => setAllMatching(true)} className="font-semibold text-brand-700 underline underline-offset-2 hover:text-brand-800">
                  Select all {total} matching candidates
                </button>
              </>
            )}
          </p>
        )}
        {state.error && <p className="text-xs text-red-600">{state.error}</p>}
        {state.message && <p className="text-xs text-emerald-700">{state.message}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {canDecide && (
          <>
            <Select name="bulkDecision" value={decision} onChange={(e) => setDecision(e.target.value)} className="h-9 w-52 text-sm" aria-label="Decision for selected">
              <option value="SELECTED">Mark Selected</option>
              <option value="CONDITIONALLY_SELECTED">Mark Conditionally selected</option>
              <option value="ON_HOLD">Mark On hold</option>
              <option value="REJECTED">Mark Rejected</option>
              <option value="UNDECIDED">Reset to Undecided</option>
            </Select>
            {decision === "REJECTED" && (
              <input
                name="bulkComment"
                placeholder="Reason for rejection (required)"
                className="h-9 w-60 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-brand-500 focus:outline-none"
              />
            )}
            <button
              type="submit"
              formAction={formAction}
              onClick={() => setLast("dec")}
              disabled={count === 0 || pending}
              className="inline-flex h-9 items-center gap-2 rounded-lg bg-ink px-4 text-sm font-medium text-brand-300 hover:bg-ink-soft disabled:cursor-not-allowed disabled:opacity-40"
            >
              {pending && <Loader2 className="h-4 w-4 animate-spin" />} Apply to selected
            </button>
          </>
        )}
        {canExport && (
          <button
            type="submit"
            formAction="/api/export/candidates/xlsx"
            formMethod="get"
            formNoValidate
            disabled={count === 0}
            className="bg-gold-gradient inline-flex h-9 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FileSpreadsheet className="h-4 w-4" /> Download selected (Excel)
          </button>
        )}
        {canExport && (
          <button
            type="submit"
            formAction="/api/export/candidates/pdf"
            formMethod="get"
            formNoValidate
            disabled={count === 0 || count > 100}
            title={count > 100 ? "Select up to 100 candidates per PDF" : "Questions, selected answers and correct answers"}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <FileDown className="h-4 w-4" /> Answer sheets (PDF)
          </button>
        )}
        {canDelete && deleteAction && (
          <button
            type="submit"
            formAction={delAction}
            formNoValidate
            disabled={count === 0 || delPending}
            onClick={(e) => {
              const what = allMatching ? `ALL ${count} candidates matching the filters (every page)` : `${count} candidate(s)`;
              if (!window.confirm(`Permanently delete ${what} with their test answers? This cannot be undone.`)) e.preventDefault();
              else setLast("del");
            }}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-red-200 bg-white px-4 text-sm font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {delPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Delete selected
          </button>
        )}
      </div>
    </div>
  );
}
