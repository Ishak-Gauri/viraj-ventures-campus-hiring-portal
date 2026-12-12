"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

const OPTIONS = [
  { value: "DRAFT", label: "Draft", text: "Not visible to students yet", dot: "bg-slate-400" },
  { value: "OPEN", label: "Open", text: "Students can register", dot: "bg-emerald-500" },
  { value: "CLOSED", label: "Closed", text: "No new registrations", dot: "bg-amber-500" },
  { value: "ARCHIVED", label: "Archived", text: "Hidden from everyone", dot: "bg-slate-700" },
] as const;

/** Drive status as a styled dropdown (coloured dot + one-line meaning). Sends a hidden input `status`. */
export function StatusSelect({ defaultValue = "DRAFT", id }: { defaultValue?: string; id?: string }) {
  const listId = useId();
  const [value, setValue] = useState(OPTIONS.some((o) => o.value === defaultValue) ? defaultValue : "DRAFT");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const cur = OPTIONS.find((o) => o.value === value)!;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  const choose = (v: string) => {
    setValue(v);
    setOpen(false);
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setActive(OPTIONS.findIndex((o) => o.value === value));
        return;
      }
      setActive((a) => (e.key === "ArrowDown" ? Math.min(a + 1, OPTIONS.length - 1) : Math.max(a - 1, 0)));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (open) choose(OPTIONS[active].value);
      else {
        setOpen(true);
        setActive(OPTIONS.findIndex((o) => o.value === value));
      }
    } else if (e.key === "Escape") setOpen(false);
  };

  return (
    <div ref={box} className="relative max-w-md">
      <input type="hidden" name="status" value={value} />
      <button
        type="button"
        id={id}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          setOpen((o) => !o);
          setActive(OPTIONS.findIndex((o) => o.value === value));
        }}
        onKeyDown={onKey}
        className={`flex h-10 w-full items-center gap-2.5 rounded-lg border bg-white px-3 text-left text-sm shadow-sm transition-colors focus:outline-none focus:ring-2 focus:ring-brand-500/20 ${
          open ? "border-brand-500" : "border-slate-300 hover:border-slate-400"
        }`}
      >
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${cur.dot}`} aria-hidden />
        <span className="font-medium text-slate-900">{cur.label}</span>
        <span className="truncate text-slate-500">— {cur.text}</span>
        <ChevronDown className={`ml-auto h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Drive status"
          className="absolute inset-x-0 top-full z-30 mt-1.5 overflow-hidden rounded-lg border border-slate-200 bg-white p-1 shadow-xl shadow-slate-900/10"
        >
          {OPTIONS.map((o, i) => (
            <li
              key={o.value}
              role="option"
              aria-selected={o.value === value}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                choose(o.value);
              }}
              className={`flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-sm ${i === active ? "bg-brand-50" : ""}`}
            >
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${o.dot}`} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-slate-900">{o.label}</span>
                <span className="block text-xs text-slate-500">{o.text}</span>
              </span>
              {o.value === value && <Check className="h-4 w-4 shrink-0 text-brand-700" aria-hidden />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
