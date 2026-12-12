import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Server-side pagination with page numbers. Works on every list page. */
export function Pagination({ page, pageSize, total, params }: { page: number; pageSize: number; total: number; params: Record<string, string | undefined> }) {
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
  const base = "inline-flex h-9 min-w-9 items-center justify-center rounded-md border px-2.5 text-sm";
  const idle = "border-slate-300 bg-white text-slate-700 hover:bg-slate-50";
  const off = "pointer-events-none border-slate-200 bg-white text-slate-300";

  return (
    <nav aria-label="Pagination" className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
      <span>
        Showing <b className="tabular-nums">{from.toLocaleString("en-IN")}</b>–<b className="tabular-nums">{to.toLocaleString("en-IN")}</b> of{" "}
        <b className="tabular-nums">{total.toLocaleString("en-IN")}</b>
      </span>
      {pages > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <Link href={href(page - 1)} aria-label="Previous page" className={cn(base, page > 1 ? idle : off)}>
            <ChevronLeft className="h-4 w-4" />
          </Link>
          {nums.map((n, i) =>
            n === "…" ? (
              <span key={`e${i}`} className="px-1 text-slate-400">…</span>
            ) : (
              <Link
                key={n}
                href={href(n)}
                aria-current={n === page ? "page" : undefined}
                className={cn(base, n === page ? "border-ink bg-ink font-semibold text-brand-300" : idle)}
              >
                {n.toLocaleString("en-IN")}
              </Link>
            ),
          )}
          <Link href={href(page + 1)} aria-label="Next page" className={cn(base, page < pages ? idle : off)}>
            <ChevronRight className="h-4 w-4" />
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
