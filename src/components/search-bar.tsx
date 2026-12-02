"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";

/**
 * Search-as-you-type box. Updates `?q=` in the URL (debounced), keeps other query
 * params, resets pagination. No submit button — results refresh while typing.
 */
export function SearchBar({
  placeholder = "Search…",
  value,
  keep = {},
  action = "",
  dark = false,
  delay = 350,
}: {
  placeholder?: string;
  value?: string;
  keep?: Record<string, string | undefined>;
  action?: string;
  dark?: boolean;
  delay?: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [text, setText] = useState(value ?? "");
  const [pending, startTransition] = useTransition();
  const last = useRef(value ?? "");

  // Keep the box in sync when the URL changes (back/forward, clear links).
  useEffect(() => {
    setText(value ?? "");
    last.current = value ?? "";
  }, [value]);

  const go = (q: string) => {
    const trimmed = q.trim();
    if (trimmed === last.current) return;
    last.current = trimmed;
    const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
    for (const [k, v] of Object.entries(keep)) {
      if (v) params.set(k, v);
    }
    if (trimmed) params.set("q", trimmed);
    else params.delete("q");
    params.delete("page");
    const qs = params.toString();
    startTransition(() => router.replace(`${action || pathname}${qs ? `?${qs}` : ""}`, { scroll: false }));
  };

  useEffect(() => {
    const t = setTimeout(() => go(text), delay);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return (
    <form
      role="search"
      className="w-full"
      onSubmit={(e) => {
        e.preventDefault();
        go(text);
      }}
    >
      <div className="relative w-full sm:max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <input
          type="text"
          name="q"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          autoComplete="off"
          className={
            dark
              ? "h-10 w-full rounded-lg border border-white/15 bg-white/5 pl-9 pr-9 text-sm text-white placeholder:text-slate-500 focus:border-brand-500 focus:outline-none"
              : "h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-9 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          }
        />
        <span className="absolute right-2 top-1/2 -translate-y-1/2">
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin text-slate-400" aria-label="Searching" />
          ) : text ? (
            <button
              type="button"
              onClick={() => setText("")}
              className="grid h-6 w-6 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
        </span>
      </div>
    </form>
  );
}
