"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";
import type { SectionCounts } from "@/lib/role-test-counts";

/** A job role as the dropdown returns it (same shape as /api/console/job-roles). */
export interface RoleItem {
  id: string;
  name: string;
  active?: boolean;
  approved: number;
  liveTest: string | null;
  liveQuestions?: number | null;
  liveCounts?: SectionCounts | null;
  pools: SectionCounts;
}

/**
 * Searchable job-role dropdown. Asks the server for at most 20 matches while you type,
 * so it works the same with 10 or 10,000 role banks.
 *
 *  single mode: shows the chosen role and submits it as a hidden input `name`
 *  multi mode:  `onPick` is called for each role; `taken` roles are shown as already added
 */
export function RoleCombobox({
  value,
  onPick,
  onClear,
  name,
  taken = [],
  takenLabel = "Added",
  details = false,
  includeInactive = false,
  placeholder = "Search job roles…",
  required,
  invalid,
  id,
}: {
  /** Single mode: the chosen role */
  value?: { id: string; name: string } | null;
  onPick: (role: RoleItem) => void;
  onClear?: () => void;
  /** Single mode: name of the hidden input carrying the id */
  name?: string;
  /** Ids (or lower-case names) that cannot be picked again */
  taken?: string[];
  takenLabel?: string;
  details?: boolean;
  includeInactive?: boolean;
  placeholder?: string;
  required?: boolean;
  invalid?: boolean;
  id?: string;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [items, setItems] = useState<RoleItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const single = !!name;

  // Fetch matches (debounced) while the list is open.
  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const sp = new URLSearchParams({ q, limit: "20" });
        if (details) sp.set("details", "1");
        if (includeInactive) sp.set("all", "1");
        const res = await fetch(`/api/console/job-roles?${sp}`, { signal: ctrl.signal });
        if (!res.ok) throw new Error();
        const data = (await res.json()) as { roles: RoleItem[]; total: number };
        setItems(data.roles);
        setTotal(data.total);
        setActive(0);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError("Could not load job roles. Try again.");
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      ctrl.abort();
      clearTimeout(t);
    };
  }, [q, open, details, includeInactive]);

  // Close on outside click.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const isTaken = (r: RoleItem) => taken.includes(r.id) || taken.includes(r.name.toLowerCase());
  const pick = (r: RoleItem) => {
    if (isTaken(r)) return;
    onPick(r);
    setQ("");
    if (single) setOpen(false);
    else input.current?.focus();
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((a) => Math.min(a + 1, items.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      if (open && items[active]) {
        e.preventDefault();
        pick(items[active]);
      }
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={box} className="relative">
      {single && <input type="hidden" name={name} value={value?.id ?? ""} required={required} />}
      <div
        className={`flex h-10 items-center gap-2 rounded-lg border bg-white px-3 shadow-sm transition-colors focus-within:ring-2 ${
          invalid ? "border-red-500 focus-within:ring-red-500/20" : "border-slate-300 focus-within:border-brand-500 focus-within:ring-brand-500/20"
        }`}
        onClick={() => {
          setOpen(true);
          input.current?.focus();
        }}
      >
        <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
        <input
          ref={input}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          autoComplete="off"
          value={open || !single ? q : (value?.name ?? "")}
          placeholder={single && value ? value.name : placeholder}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
        {loading ? (
          <Loader2 className="h-4 w-4 shrink-0 animate-spin text-slate-400" aria-hidden />
        ) : single && value && onClear ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClear();
              setQ("");
            }}
            className="grid h-6 w-6 shrink-0 place-items-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Clear job role"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
        )}
      </div>

      {open && (
        <div className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl shadow-slate-900/10">
          <ul id={listId} role="listbox" className="max-h-72 overflow-y-auto py-1">
            {error && <li className="px-3 py-3 text-sm text-red-600">{error}</li>}
            {!error && !loading && items.length === 0 && (
              <li className="px-3 py-3 text-sm text-slate-500">{q ? `No job role matches “${q}”.` : "No job roles yet."}</li>
            )}
            {items.map((r, i) => {
              const off = isTaken(r);
              const chosen = single && value?.id === r.id;
              return (
                <li
                  key={r.id}
                  role="option"
                  aria-selected={i === active}
                  aria-disabled={off}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    pick(r);
                  }}
                  className={`flex cursor-pointer items-center gap-3 px-3 py-2 text-sm ${off ? "cursor-not-allowed opacity-50" : i === active ? "bg-brand-50" : ""}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium text-slate-900">
                      {r.name}
                      {r.active === false && <span className="ml-1.5 text-xs font-normal text-slate-500">(inactive)</span>}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {r.approved} approved question{r.approved === 1 ? "" : "s"}
                      {r.liveTest ? ` · ${r.liveTest}` : " · no live test"}
                    </span>
                  </span>
                  {off ? (
                    <span className="shrink-0 text-xs font-medium text-slate-500">{takenLabel}</span>
                  ) : chosen ? (
                    <Check className="h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                  ) : null}
                </li>
              );
            })}
          </ul>
          {total > items.length && (
            <p className="border-t border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-500">
              Showing {items.length} of {total.toLocaleString("en-IN")} — keep typing to narrow the list.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
