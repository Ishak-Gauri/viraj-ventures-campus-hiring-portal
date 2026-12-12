"use client";

import { useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

export const SORTS = [
  { value: "closing", label: "Closing soon" },
  { value: "newest", label: "Newest" },
  { value: "name", label: "Name A–Z" },
] as const;
export const SIZES = [20, 50, 100] as const;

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
            ? "col-span-2 inline-flex h-10 items-center justify-center rounded-lg border border-slate-900 bg-slate-900 px-3.5 text-sm font-medium text-white sm:col-auto"
            : "col-span-2 inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 sm:col-auto"
        }
      >
        Closing this week
      </button>

      <label className="sr-only" htmlFor="f-sort">Sort</label>
      <select id="f-sort" value={sort} onChange={(e) => set("sort", e.target.value === "closing" ? null : e.target.value)} className={`${select} w-full sm:w-auto`}>
        {SORTS.map((s) => (
          <option key={s.value} value={s.value}>{s.label}</option>
        ))}
      </select>

      <label className="sr-only" htmlFor="f-size">Rows per page</label>
      <select id="f-size" value={size} onChange={(e) => set("size", e.target.value === "20" ? null : e.target.value)} className={`${select} w-full sm:w-auto`}>
        {SIZES.map((n) => (
          <option key={n} value={n}>{n} per page</option>
        ))}
      </select>

      {pending && <Loader2 className="h-4 w-4 animate-spin text-slate-400" aria-label="Updating" />}
    </div>
  );
}
