"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

/** Client-side pager: "Showing x–y of n" plus Previous / Next and a short window of page numbers (fine for 1,000+ pages). */
export function ClientPager({
  page,
  pages,
  total,
  perPage,
  onPage,
}: {
  page: number;
  pages: number;
  total: number;
  perPage: number;
  onPage: (n: number) => void;
}) {
  const from = total ? (page - 1) * perPage + 1 : 0;
  const to = Math.min(page * perPage, total);
  const nums: (number | "…")[] = [];
  for (let n = 1; n <= pages; n++) {
    if (n === 1 || n === pages || Math.abs(n - page) <= 1) nums.push(n);
    else if (nums[nums.length - 1] !== "…") nums.push("…");
  }
  const btn = "inline-flex h-8 min-w-8 items-center justify-center rounded-md border px-2 text-sm tabular-nums transition-colors";
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-600">
      <span>
        Showing <b className="font-semibold text-slate-900">{from.toLocaleString("en-IN")}–{to.toLocaleString("en-IN")}</b> of{" "}
        <b className="font-semibold text-slate-900">{total.toLocaleString("en-IN")}</b>
      </span>
      {pages > 1 && (
        <span className="flex items-center gap-1">
          <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className={`${btn} border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40`} aria-label="Previous page">
            <ChevronLeft className="h-4 w-4" />
          </button>
          {nums.map((n, i) =>
            n === "…" ? (
              <span key={`e${i}`} className="px-1 text-slate-400">…</span>
            ) : (
              <button
                key={n}
                type="button"
                onClick={() => onPage(n)}
                aria-current={n === page ? "page" : undefined}
                className={`${btn} ${n === page ? "border-ink bg-ink font-semibold text-brand-300" : "border-slate-200 bg-white hover:bg-slate-100"}`}
              >
                {n.toLocaleString("en-IN")}
              </button>
            ),
          )}
          <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className={`${btn} border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40`} aria-label="Next page">
            <ChevronRight className="h-4 w-4" />
          </button>
        </span>
      )}
    </div>
  );
}
