"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";

interface DriveItem {
  id: string;
  name: string;
  code: string;
  status: string;
  candidates: number;
}
const DOT: Record<string, string> = {
  OPEN: "bg-emerald-500",
  DRAFT: "bg-slate-400",
  CLOSED: "bg-amber-500",
};

/**
 * Searchable drive filter for list pages (dashboard, scoreboard, review). It asks the server for
 * at most 20 drives while you type, so it stays fast with 10,000+ drives. Picking one updates `?drive=`.
 */
export function DrivePicker({
  value,
  allLabel = "All drives",
  clear = [],
  param = "drive",
  allowAll = true,
}: {
  /** The chosen drive (id + name), if any */
  value?: { id: string; name: string } | null;
  allLabel?: string;
  /** Other params to reset when the drive changes (e.g. role) */
  clear?: string[];
  param?: string;
  /** Show an "All drives" option */
  allowAll?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [items, setItems] = useState<DriveItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  // False until the first answer arrives, so "No drives" is never shown before the search has run
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r = await fetch(
          `/api/console/drives?${new URLSearchParams({ q, scope: "view" })}`,
          { signal: ctrl.signal },
        );
        if (r.ok) {
          const d = (await r.json()) as { drives: DriveItem[]; total: number };
          setItems(d.drives);
          setTotal(d.total);
          setLoaded(true);
        } else {
          setItems([]);
          setLoaded(true);
        }
      } catch {
        if (!ctrl.signal.aborted) setLoaded(true); // network error: show "no drives" instead of spinning forever
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 200);
    return () => {
      ctrl.abort();
      clearTimeout(t);
    };
  }, [q, open]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) =>
      !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  function go(id: string | null) {
    const next = new URLSearchParams(sp.toString());
    if (id) next.set(param, id);
    else next.delete(param);
    next.delete("page");
    for (const c of clear) next.delete(c);
    setOpen(false);
    setQ("");
    router.push(`${pathname}?${next.toString()}`);
  }

  return (
    <div ref={box} className="relative w-full sm:w-72">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        className="flex h-10 w-full items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-left text-sm text-slate-800 shadow-sm hover:border-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
      >
        <span className="min-w-0 flex-1 truncate">
          {value?.name ?? allLabel}
        </span>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-1 w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center gap-2 border-b border-slate-200 px-3">
            <Search className="h-4 w-4 text-slate-400" aria-hidden />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
              placeholder="Search drive name or link"
              aria-label="Search drives"
              className="h-10 min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
            />
            {loading && (
              <Loader2
                className="h-4 w-4 animate-spin text-slate-400"
                aria-hidden
              />
            )}
          </div>
          <ul
            id={listId}
            role="listbox"
            className="max-h-72 overflow-y-auto py-1"
          >
            {allowAll && (
              <li
                role="option"
                aria-selected={!value}
                onClick={() => go(null)}
                className="flex cursor-pointer items-center gap-2 px-3 py-2 text-sm hover:bg-slate-50"
              >
                <span className="flex-1 font-medium text-slate-700">
                  {allLabel}
                </span>
                {!value && (
                  <Check className="h-4 w-4 text-brand-700" aria-hidden />
                )}
              </li>
            )}
            {items.map((d) => (
              <li
                key={d.id}
                role="option"
                aria-selected={value?.id === d.id}
                onClick={() => go(d.id)}
                className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-sm hover:bg-slate-50"
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${DOT[d.status] ?? "bg-slate-400"}`}
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-slate-900">
                    {d.name}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {d.candidates.toLocaleString("en-IN")} student
                    {d.candidates === 1 ? "" : "s"} · /drive/{d.code}
                  </span>
                </span>
                {value?.id === d.id && (
                  <Check
                    className="h-4 w-4 shrink-0 text-brand-700"
                    aria-hidden
                  />
                )}
              </li>
            ))}
            {(loading || !loaded) && items.length === 0 && (
              <li className="flex items-center justify-center gap-2 px-3 py-4 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading
                drives…
              </li>
            )}
            {loaded && !loading && items.length === 0 && (
              <li className="px-3 py-4 text-center text-sm text-slate-500">
                {q
                  ? `No drive matches “${q}”.`
                  : "No drives yet. Create one in Recruitment drives."}
              </li>
            )}
          </ul>
          {total > items.length && (
            <p className="border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-xs text-slate-500">
              Latest {items.length} of {total.toLocaleString("en-IN")} — type to
              find others
            </p>
          )}
          {value && (
            <button
              type="button"
              onClick={() => go(null)}
              className="flex w-full items-center gap-1.5 border-t border-slate-100 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <X className="h-3.5 w-3.5" aria-hidden /> Set as default
            </button>
          )}
        </div>
      )}
    </div>
  );
}
