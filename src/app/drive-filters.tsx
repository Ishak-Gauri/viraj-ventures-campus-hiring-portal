"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

import { DEFAULT_SIZE, SIZES, SORTS } from "./drive-list-options";

/** Role / closing-soon / sort / page-size controls for the public drive list. Keeps every other URL param. */
export function DriveFilters({
  roles,
  role,
  sort,
  size,
  soon,
}: {
  roles: { title: string; count: number }[];
  role: string;
  sort: string;
  size: number;
  soon: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();

  const set = (key: string, value: string | null) => {
    const p = new URLSearchParams(window.location.search);
    if (value) p.set(key, value);
    else p.delete(key);
    p.delete("page");
    const qs = p.toString();
    start(() => router.replace(`${pathname}${qs ? `?${qs}` : ""}#drives`, { scroll: false }));
  };

  const select =
    "h-10 rounded-lg border border-slate-300 bg-white pl-3 pr-8 text-sm text-slate-800 shadow-sm focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10";

  return (
    <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
      <label className="sr-only" htmlFor="f-role">Job role</label>
      <select id="f-role" value={role} onChange={(e) => set("role", e.target.value || null)} className={`${select} col-span-2 w-full sm:w-auto sm:max-w-[14rem]`}>
        <option value="">All job roles</option>
        {roles.map((r) => (
          <option key={r.title} value={r.title}>
            {r.title} ({r.count.toLocaleString("en-IN")})
          </option>
        ))}
      </select>

      <button
        type="button"
        aria-pressed={soon}
        onClick={() => set("soon", soon ? null : "1")}
        className={
          soon
            ? "col-span-2 inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-brand-300/60 bg-brand-300/15 px-3.5 text-sm font-medium text-brand-200 sm:col-auto"
            : "col-span-2 inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-white/[0.14] bg-white/[0.04] px-3.5 text-sm font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white sm:col-auto"
        }
      >
        <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${soon ? "bg-brand-300" : "bg-slate-500"}`} />
        Closing this week
      </button>

      <label className="sr-only" htmlFor="f-sort">Sort</label>
      <select id="f-sort" value={sort} onChange={(e) => set("sort", e.target.value === "closing" ? null : e.target.value)} className={`${select} w-full sm:w-auto`}>
        {SORTS.map((s) => (
          <option key={s.value} value={s.value}>{s.label}</option>
        ))}
      </select>

      <label className="sr-only" htmlFor="f-size">Rows per page</label>
      <select id="f-size" value={size} onChange={(e) => set("size", Number(e.target.value) === DEFAULT_SIZE ? null : e.target.value)} className={`${select} w-full sm:w-auto`}>
        {SIZES.map((n) => (
          <option key={n} value={n}>{n} per page</option>
        ))}
      </select>

      {pending && <Loader2 className="h-4 w-4 animate-spin text-brand-300" aria-label="Updating" />}
    </div>
  );
}
