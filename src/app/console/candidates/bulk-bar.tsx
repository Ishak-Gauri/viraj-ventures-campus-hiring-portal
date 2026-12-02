"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { CheckSquare, FileDown, FileSpreadsheet, Loader2, Trash2 } from "lucide-react";
import { Select } from "@/components/ui/form";
import type { ActionState } from "@/lib/action-state";

/** Bulk actions for selected candidates: set decision or download selected as Excel. */
type Act = (s: ActionState, fd: FormData) => Promise<ActionState>;
const noop: Act = async () => ({});

export function BulkBar({ action, canDecide, canExport, deleteAction, canDelete = false }: { action: Act; canDecide: boolean; canExport: boolean; deleteAction?: Act; canDelete?: boolean }) {
  const [decState, formAction, pending] = useActionState(action, {});
  const [delState, delAction, delPending] = useActionState(deleteAction ?? noop, {});
  const [last, setLast] = useState<"dec" | "del">("dec");
  const state = last === "del" ? delState : decState;
  const [count, setCount] = useState(0);
  const [decision, setDecision] = useState("SELECTED");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const sync = () => setCount(form.querySelectorAll<HTMLInputElement>('input[type=checkbox][name="ids"]:checked').length);
    form.addEventListener("change", sync);
    sync();
    return () => form.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (state.ok) {
      const form = ref.current?.closest("form");
      form?.querySelectorAll<HTMLInputElement>('input[type=checkbox][name="ids"]').forEach((b) => (b.checked = false));
      form?.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }, [decState, delState]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={ref} className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
      <p className="flex items-center gap-2 text-sm text-slate-700">
        <CheckSquare className="h-4 w-4 text-brand-600" aria-hidden />
        <b className="tabular-nums">{count}</b> selected
        {state.error && <span className="text-red-600">· {state.error}</span>}
        {state.message && <span className="text-emerald-700">· {state.message}</span>}
      </p>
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
              if (!window.confirm(`Permanently delete ${count} candidate(s) with their test answers? This cannot be undone.`)) e.preventDefault();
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
