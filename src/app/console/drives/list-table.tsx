"use client";

import { useState } from "react";
import { Check, ChevronLeft, ChevronRight, Pencil, Plus, Trash2, X } from "lucide-react";

export const ROWS_PER_PAGE = 6;

/** Prev / page x of y / Next under a table. Renders nothing when everything fits on one page. */
export function MiniPager({
  page,
  pages,
  total,
  onPage,
  noun,
}: {
  page: number;
  pages: number;
  total: number;
  onPage: (p: number) => void;
  noun: string;
}) {
  if (pages <= 1) return null;
  const from = (page - 1) * ROWS_PER_PAGE + 1;
  const to = Math.min(total, page * ROWS_PER_PAGE);
  const btn =
    "inline-flex h-8 items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-40";
  return (
    <div className="flex items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-4 py-2.5 text-xs text-slate-500">
      <span>
        {from}–{to} of {total} {noun}
      </span>
      <span className="flex items-center gap-1.5">
        <button type="button" className={btn} disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden /> Prev
        </button>
        <span className="px-1.5 tabular-nums text-slate-700">
          {page} / {pages}
        </span>
        <button type="button" className={btn} disabled={page >= pages} onClick={() => onPage(page + 1)}>
          Next <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        </button>
      </span>
    </div>
  );
}

/**
 * Editable list as a table (colleges, courses): S.No, name, Edit / Delete; an Add row at the bottom.
 * Pasting several lines (or a comma-separated list) into Add adds one row each. Submits one hidden field `name`
 * with the values joined by new lines (same format the server already reads).
 */
export function ListTable({
  name,
  initial,
  noun,
  placeholder,
}: {
  name: string;
  initial: string[];
  /** Singular, e.g. "college" */
  noun: string;
  placeholder: string;
}) {
  const [items, setItems] = useState<string[]>(initial);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<number | null>(null);
  const [editText, setEditText] = useState("");
  const [page, setPage] = useState(1);
  const [note, setNote] = useState<string | null>(null);

  const pages = Math.max(1, Math.ceil(items.length / ROWS_PER_PAGE));
  const cur = Math.min(page, pages);
  const start = (cur - 1) * ROWS_PER_PAGE;
  const visible = items.slice(start, start + ROWS_PER_PAGE);
  const has = (v: string, except = -1) => items.some((x, i) => i !== except && x.toLowerCase() === v.toLowerCase());

  const add = () => {
    // Same split as the server: one entry per line or per comma.
    const parts = draft
      .split(/[\n,]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    const fresh = parts.filter((p, i) => !has(p) && parts.findIndex((q) => q.toLowerCase() === p.toLowerCase()) === i);
    const next = [...items, ...fresh];
    setItems(next);
    setDraft("");
    setNote(fresh.length < parts.length ? "Already in the list — skipped." : null);
    setPage(Math.max(1, Math.ceil(next.length / ROWS_PER_PAGE)));
  };
  const saveEdit = () => {
    if (editing == null) return;
    const v = editText.replace(/,/g, " ").replace(/\s+/g, " ").trim();
    if (!v) return;
    if (has(v, editing)) return setNote("Already in the list.");
    setItems((list) => list.map((x, i) => (i === editing ? v : x)));
    setEditing(null);
    setNote(null);
  };
  const remove = (i: number) => {
    setItems((list) => list.filter((_, j) => j !== i));
    if (editing === i) setEditing(null);
  };
  const iconBtn = "grid h-8 w-8 place-items-center rounded-md text-slate-500 transition-colors";

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <table className="w-full text-sm">
        <thead>
          <tr className="divide-x divide-slate-200 border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold text-slate-500">
            <th scope="col" className="w-14 px-3 py-2 text-center font-semibold">S.No</th>
            <th scope="col" className="px-3 py-2 font-semibold capitalize">{noun}</th>
            <th scope="col" className="w-24 px-3 py-2 text-right font-semibold">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {items.length === 0 && (
            <tr>
              <td colSpan={3} className="px-3 py-4 text-center text-sm text-slate-500">
                No {noun} added — every {noun} can apply.
              </td>
            </tr>
          )}
          {visible.map((item, k) => {
            const i = start + k;
            const isEdit = editing === i;
            return (
              <tr key={`${item}-${i}`} className="divide-x divide-slate-100 hover:bg-slate-50/60">
                <td className="px-3 py-2 text-center tabular-nums text-slate-500">{i + 1}</td>
                <td className="px-3 py-1.5">
                  {isEdit ? (
                    <input
                      autoFocus
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          saveEdit();
                        }
                        if (e.key === "Escape") setEditing(null);
                      }}
                      maxLength={200}
                      aria-label={`Edit ${noun}`}
                      className="h-8 w-full rounded-md border border-brand-500 px-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                    />
                  ) : (
                    <span className="break-words text-slate-900">{item}</span>
                  )}
                </td>
                <td className="px-2 py-1">
                  <span className="flex justify-end gap-0.5">
                    {isEdit ? (
                      <>
                        <button type="button" onClick={saveEdit} className={`${iconBtn} hover:bg-emerald-50 hover:text-emerald-700`} aria-label="Save">
                          <Check className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => setEditing(null)} className={`${iconBtn} hover:bg-slate-100`} aria-label="Cancel">
                          <X className="h-4 w-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(i);
                            setEditText(item);
                          }}
                          className={`${iconBtn} hover:bg-slate-100 hover:text-slate-900`}
                          aria-label={`Edit ${item}`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => remove(i)} className={`${iconBtn} hover:bg-red-50 hover:text-red-600`} aria-label={`Delete ${item}`}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <MiniPager page={cur} pages={pages} total={items.length} onPage={setPage} noun={`${noun}s`} />
      <div className="flex gap-2 border-t border-slate-200 bg-slate-50/60 p-2.5">
        <textarea
          rows={1}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          aria-label={`Add ${noun}`}
          className="h-9 min-w-0 flex-1 resize-none rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm leading-tight focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
        />
        <button
          type="button"
          onClick={add}
          disabled={!draft.trim()}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-ink px-3 text-sm font-semibold text-brand-300 transition-opacity disabled:opacity-40"
        >
          <Plus className="h-4 w-4" aria-hidden /> Add
        </button>
      </div>
      {note && <p className="border-t border-slate-200 px-3 py-1.5 text-xs text-amber-700">{note}</p>}
      <input type="hidden" name={name} value={items.join("\n")} />
    </div>
  );
}
