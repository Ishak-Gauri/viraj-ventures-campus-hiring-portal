"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

export const YEAR_MIN = 1950;
export const YEAR_MAX = 2100;
const PAGE = 12;
const pageStart = (y: number) => y - (((y - YEAR_MIN) % PAGE) + PAGE) % PAGE;

/** A page of 12 years with ‹ › to move back or forward — no fixed end year (works for 2030, 2040 …). */
export function YearGrid({
  selected,
  onPick,
  focusYear,
  inRange,
}: {
  selected: (y: number) => boolean;
  onPick: (y: number) => void;
  focusYear: number;
  /** Light highlight between two ends of a range */
  inRange?: (y: number) => boolean;
}) {
  const [start, setStart] = useState(pageStart(focusYear));
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: PAGE }, (_, i) => start + i).filter((y) => y <= YEAR_MAX);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => setStart((s) => Math.max(YEAR_MIN, s - PAGE))} disabled={start <= YEAR_MIN} className="grid h-8 w-8 place-items-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-30" aria-label="Earlier years">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-sm font-semibold tabular-nums text-slate-900">
          {years[0]} – {years[years.length - 1]}
        </span>
        <button type="button" onClick={() => setStart((s) => Math.min(pageStart(YEAR_MAX), s + PAGE))} disabled={start + PAGE > YEAR_MAX} className="grid h-8 w-8 place-items-center rounded-md text-slate-600 hover:bg-slate-100 disabled:opacity-30" aria-label="Later years">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-4 gap-1.5" role="group" aria-label={`Years ${years[0]} to ${years[years.length - 1]}`}>
        {years.map((y) => {
          const on = selected(y);
          const mid = !on && inRange?.(y);
          return (
            <button
              key={y}
              type="button"
              onClick={() => onPick(y)}
              aria-pressed={on}
              className={`relative h-9 rounded-md text-sm tabular-nums ring-1 transition-colors ${
                on ? "bg-ink font-semibold text-brand-300 ring-ink" : mid ? "bg-[#fbf6ea] text-slate-900 ring-[#e6d9bf]" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"
              }`}
            >
              {y}
              {y === thisYear && <span className={`absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${on ? "bg-brand-300" : "bg-brand-600"}`} aria-hidden />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** One year: type it, or open a calendar-style year grid. */
export function YearField({ value, onChange, label, min = YEAR_MIN, max = YEAR_MAX }: { value: number; onChange: (y: number) => void; label: string; min?: number; max?: number }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(String(value));
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setText(String(value)), [value]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  const commit = (t: string) => {
    const n = Number(t);
    if (Number.isInteger(n) && n >= min && n <= max) onChange(n);
    else setText(String(value));
  };
  return (
    <div ref={box} className="relative">
      <div className="flex h-10 items-center rounded-lg border border-slate-300 bg-white shadow-sm focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
        <input
          value={text}
          inputMode="numeric"
          maxLength={4}
          aria-label={label}
          onChange={(e) => {
            const t = e.target.value.replace(/\D/g, "");
            setText(t);
            if (t.length === 4) commit(t);
          }}
          onBlur={() => commit(text)}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp" && value < max) {
              e.preventDefault();
              onChange(value + 1);
            }
            if (e.key === "ArrowDown" && value > min) {
              e.preventDefault();
              onChange(value - 1);
            }
          }}
          className="h-full min-w-0 flex-1 rounded-l-lg bg-transparent px-3 text-sm tabular-nums focus:outline-none"
        />
        <button type="button" onClick={() => setOpen((o) => !o)} className="grid h-full w-10 place-items-center rounded-r-lg border-l border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900" aria-label={`Choose ${label.toLowerCase()} from a calendar`} aria-expanded={open}>
          <CalendarDays className="h-4 w-4" />
        </button>
      </div>
      {open && (
        <div className="absolute left-0 z-30 mt-1 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
          <YearGrid
            focusYear={value}
            selected={(y) => y === value}
            onPick={(y) => {
              if (y >= min && y <= max) {
                onChange(y);
                setOpen(false);
              }
            }}
          />
        </div>
      )}
    </div>
  );
}
