import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Server-side pagination with page numbers. Works on every list page. */
export function Pagination({
  page,
  pageSize,
  total,
  params,
  dark = false,
  alwaysShowControls = false,
}: {
  page: number;
  pageSize: number;
  total: number;
  params: Record<string, string | undefined>;
  /** Champagne styling for the black & gold candidate pages */
  dark?: boolean;
  /** Show Previous / Next even when everything fits on one page */
  alwaysShowControls?: boolean;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => {
    const sp = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v && k !== "page") sp.set(k, v);
    sp.set("page", String(p));
    return `?${sp.toString()}`;
  };
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);

  // Compact page list: 1 … 4 5 [6] 7 8 … 20
  const nums: (number | "…")[] = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i);
    else if (nums[nums.length - 1] !== "…") nums.push("…");
  }
  const base = "inline-flex h-9 min-w-9 items-center justify-center gap-1 rounded-md border px-2.5 text-sm transition-colors";
  const idle = dark ? "border-[#e0d2b6] bg-[#fffdf9] text-stone-700 hover:border-brand-600 hover:bg-brand-50 hover:text-ink" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50";
  const off = dark ? "pointer-events-none border-[#ece2cd] bg-transparent text-stone-400" : "pointer-events-none border-slate-200 bg-white text-slate-300";
  const current = dark ? "border-ink bg-ink font-semibold text-brand-300" : "border-ink bg-ink font-semibold text-brand-300";

  return (
    <nav aria-label="Pagination" className={cn("flex gap-3 border-t px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between", dark ? "flex-row items-center justify-between" : "flex-col", dark ? "border-[#e6d9bf] bg-[#f8f1e3]/60 text-stone-600 [&_b]:text-ink" : "border-slate-100 text-slate-600")}>
      <span>
        <span className={dark ? "hidden min-[400px]:inline" : undefined}>Showing </span><b className="tabular-nums">{from.toLocaleString("en-IN")}</b>–<b className="tabular-nums">{to.toLocaleString("en-IN")}</b> of{" "}
        <b className="tabular-nums">{total.toLocaleString("en-IN")}</b>
      </span>
      {(pages > 1 || alwaysShowControls) && (
        <div className={cn("flex items-center gap-1.5", !dark && "flex-wrap")}>
          <Link href={href(page - 1)} aria-label="Previous page" aria-disabled={page <= 1} tabIndex={page > 1 ? undefined : -1} className={cn(base, page > 1 ? idle : off)}>
            <ChevronLeft className="h-4 w-4" aria-hidden />
            {alwaysShowControls && <span className="pr-0.5">Prev</span>}
          </Link>
          {nums.map((n, i) =>
            n === "…" ? (
              <span key={`e${i}`} className={cn("px-1", dark ? "hidden text-stone-400 sm:inline" : "text-slate-400")}>…</span>
            ) : (
              <Link
                key={n}
                href={href(n)}
                aria-current={n === page ? "page" : undefined}
                className={cn(base, n === page ? current : idle, dark && n !== page && "hidden sm:inline-flex")}
              >
                {n.toLocaleString("en-IN")}
              </Link>
            ),
          )}
          <Link href={href(page + 1)} aria-label="Next page" aria-disabled={page >= pages} tabIndex={page < pages ? undefined : -1} className={cn(base, page < pages ? idle : off)}>
            {alwaysShowControls && <span className="pl-0.5">Next</span>}
            <ChevronRight className="h-4 w-4" aria-hidden />
          </Link>
        </div>
      )}
    </nav>
  );
}

export function pageOf(v: string | undefined) {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : 1;
}
