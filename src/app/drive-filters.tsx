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
    start(() =>
      router.replace(`${pathname}${qs ? `?${qs}` : ""}#drives`, {
        scroll: false,
      }),
    );
  };

  const select =
    "h-10 rounded-lg border border-[#dccdaf] bg-[#fffdf9] pl-3 pr-8 text-sm text-stone-800 shadow-sm focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-600/25";

  return (
    <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
      <label className="sr-only" htmlFor="f-role">
        Job role
      </label>
      <select
        id="f-role"
        value={role}
        onChange={(e) => set("role", e.target.value || null)}
        className={`${select} w-full min-w-0 sm:w-auto sm:max-w-[14rem]`}
      >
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
            ? "inline-flex h-10 min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-ink bg-ink px-3.5 text-sm font-semibold text-brand-300 "
            : "inline-flex h-10 min-w-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#dccdaf] bg-[#fffdf9] px-3.5 text-sm font-medium text-stone-700 shadow-sm transition-colors hover:border-brand-600 hover:text-ink "
        }
      >
        <span
          aria-hidden
          className={`h-1.5 w-1.5 rounded-full ${soon ? "bg-brand-300" : "bg-brand-600"}`}
        />
        <span className="sm:hidden">Closing this week</span>
        <span className="hidden sm:inline">Closing this week</span>
      </button>

      <label className="sr-only" htmlFor="f-sort">
        Sort
      </label>
      <select
        id="f-sort"
        value={sort}
        onChange={(e) =>
          set("sort", e.target.value === "closing" ? null : e.target.value)
        }
        className={`${select} w-full min-w-0 sm:w-auto`}
      >
        {SORTS.map((s) => (
          <option key={s.value} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>

      <label className="sr-only" htmlFor="f-size">
        Rows per page
      </label>
      <select
        id="f-size"
        value={size}
        onChange={(e) =>
          set(
            "size",
            Number(e.target.value) === DEFAULT_SIZE ? null : e.target.value,
          )
        }
        className={`${select} w-full min-w-0 sm:w-auto`}
      >
        {SIZES.map((n) => (
          <option key={n} value={n}>
            {n} / page
          </option>
        ))}
      </select>

      {pending && (
        <Loader2
          className="h-4 w-4 animate-spin text-brand-700"
          aria-label="Updating"
        />
      )}
    </div>
  );
}
