"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { Check, FolderPlus, Loader2, Plus, Search } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { FormAlert } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";

interface DriveItem {
  id: string;
  name: string;
  code: string;
  status: string;
  endsAt: string | null;
  roles: number;
  candidates: number;
  hasPaper: boolean;
}

const STATUS_DOT: Record<string, string> = { OPEN: "bg-emerald-500", DRAFT: "bg-slate-400", CLOSED: "bg-amber-500" };

/**
 * "Add to drive" for one test paper: search drives (latest first, 20 at a time, so 10,000+ drives are fine),
 * pick one, and the paper becomes a job role in that drive.
 */
export function AddToDriveButton({
  action,
  assessmentId,
  paperTitle,
  canAdd,
  large = false,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  assessmentId: string;
  paperTitle: string;
  /** Only published papers can be added */
  canAdd: boolean;
  /** Page-header size instead of table-row size */
  large?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [items, setItems] = useState<DriveItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState<DriveItem | null>(null);
  const [state, formAction] = useActionState(action, {});

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/console/drives?${new URLSearchParams({ q, assessment: assessmentId })}`, { signal: ctrl.signal });
        if (res.ok) {
          const data = (await res.json()) as { drives: DriveItem[]; total: number };
          setItems(data.drives);
          setTotal(data.total);
        }
      } catch {
        /* aborted */
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      ctrl.abort();
      clearTimeout(t);
    };
  }, [q, open, assessmentId, state]);

  if (!canAdd)
    return (
      <span
        className="inline-flex h-8 cursor-not-allowed items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 px-2.5 text-xs font-medium text-slate-400"
        title="Publish this test paper first, then add it to a drive"
      >
        <FolderPlus className="h-3.5 w-3.5" aria-hidden /> Add to drive
      </span>
    );

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setPicked(null);
        }}
        className={`inline-flex items-center gap-1.5 whitespace-nowrap bg-ink font-semibold text-brand-300 hover:bg-[#1f1d1a] ${large ? "h-10 rounded-lg px-4 text-sm" : "h-8 rounded-md px-2.5 text-xs"}`}
      >
        <FolderPlus className={large ? "h-4 w-4" : "h-3.5 w-3.5"} aria-hidden /> Add to drive
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add to a drive"
        size="md"
        footer={
          <form action={formAction} className="flex w-full items-center justify-between gap-2">
            <Link href="/console/drives/new" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
              <Plus className="h-4 w-4" aria-hidden /> New drive
            </Link>
            <span className="flex gap-2">
              <button type="button" onClick={() => setOpen(false)} className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
                {state.ok ? "Done" : "Cancel"}
              </button>
              <input type="hidden" name="driveId" value={picked?.id ?? ""} />
              <SubmitButton pendingText="Adding…" disabled={!picked || picked.hasPaper}>
                Add to drive
              </SubmitButton>
            </span>
          </form>
        }
      >
        <p className="text-sm text-slate-600">
          <b className="font-semibold text-slate-900">{paperTitle}</b> becomes a job role in the drive you choose. Students who pick that role take this test.
        </p>
        {state.error && <div className="mt-3"><FormAlert>{state.error}</FormAlert></div>}
        {state.message && <div className="mt-3"><FormAlert tone="success">{state.message}</FormAlert></div>}
        <div className="mt-4 flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
          <Search className="h-4 w-4 text-slate-400" aria-hidden />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search drives by name or link"
            aria-label="Search drives"
            className="h-full min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
          />
          {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-400" aria-hidden />}
        </div>
        <ul role="listbox" aria-label="Drives" className="mt-3 max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
          {!loading && items.length === 0 && (
            <li className="px-4 py-6 text-center text-sm text-slate-500">{q ? `No drive matches “${q}”.` : "No drives yet."}</li>
          )}
          {items.map((d) => {
            const on = picked?.id === d.id;
            return (
              <li
                key={d.id}
                role="option"
                aria-selected={on}
                aria-disabled={d.hasPaper}
                onClick={() => !d.hasPaper && setPicked(d)}
                className={`flex items-center gap-3 px-4 py-3 text-sm ${d.hasPaper ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-slate-50"} ${on ? "bg-brand-50" : ""}`}
              >
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${STATUS_DOT[d.status] ?? "bg-slate-400"}`} title={d.status} aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-slate-900">{d.name}</span>
                  <span className="block truncate text-xs text-slate-500">
                    {d.status.charAt(0) + d.status.slice(1).toLowerCase()} · {d.roles} role{d.roles === 1 ? "" : "s"} · {d.candidates} student{d.candidates === 1 ? "" : "s"} · /drive/{d.code}
                  </span>
                </span>
                {d.hasPaper ? (
                  <span className="shrink-0 text-xs font-medium text-slate-500">Already added</span>
                ) : on ? (
                  <Check className="h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                ) : null}
              </li>
            );
          })}
        </ul>
        {total > items.length && (
          <p className="mt-2 text-xs text-slate-500">
            Showing the latest {items.length} of {total.toLocaleString("en-IN")} drives — type to find older ones.
          </p>
        )}
      </Modal>
    </>
  );
}
