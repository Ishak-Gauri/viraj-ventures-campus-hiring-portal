import Link from "next/link";
import { Search, X } from "lucide-react";

/**
 * GET search box (server component). Keeps other query params, resets page to 1.
 */
export function SearchBar({
  placeholder = "Search…",
  value,
  keep = {},
  action = "",
  dark = false,
}: {
  placeholder?: string;
  value?: string;
  keep?: Record<string, string | undefined>;
  action?: string;
  dark?: boolean;
}) {
  const clearParams = new URLSearchParams(Object.entries(keep).filter(([, v]) => !!v) as [string, string][]).toString();
  return (
    <form method="get" action={action || undefined} role="search" className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
      {Object.entries(keep).map(([k, v]) => (v ? <input key={k} type="hidden" name={k} value={v} /> : null))}
      <div className="relative w-full sm:max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <input
          type="search"
          name="q"
          defaultValue={value}
          placeholder={placeholder}
          aria-label={placeholder}
          className={
            dark
              ? "h-10 w-full rounded-lg border border-white/15 bg-white/5 pl-9 pr-3 text-sm text-white placeholder:text-slate-500 focus:border-brand-500 focus:outline-none"
              : "h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          }
        />
      </div>
      <div className="flex gap-2">
        <button type="submit" className="h-10 rounded-lg bg-ink px-4 text-sm font-medium text-brand-300 hover:bg-ink-soft">
          Search
        </button>
        {value && (
          <Link
            href={`${action || "?"}${action ? "?" : ""}${clearParams}`}
            className="inline-flex h-10 items-center gap-1 rounded-lg px-3 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            <X className="h-4 w-4" aria-hidden /> Clear
          </Link>
        )}
      </div>
    </form>
  );
}
