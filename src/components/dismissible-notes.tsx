"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, X } from "lucide-react";

/** Small stable hash so a note stays hidden until its text actually changes. */
function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/**
 * "Good to know" notes with a ✕ on each one. A closed note is remembered in this browser
 * (per test) and is not shown again — unless the situation changes and the text is different.
 */
export function DismissibleNotes({ notes, storageKey, title = "Good to know" }: { notes: string[]; storageKey: string; title?: string }) {
  const key = `cr:hidden-notes:${storageKey}`;
  const [hidden, setHidden] = useState<Set<string> | null>(null); // null until read from storage (avoids a flash)

  useEffect(() => {
    try {
      setHidden(new Set(JSON.parse(localStorage.getItem(key) ?? "[]") as string[]));
    } catch {
      setHidden(new Set());
    }
  }, [key]);

  const save = (next: Set<string>) => {
    setHidden(next);
    try {
      // keep only hashes of notes that still exist, so storage does not grow forever
      const live = new Set(notes.map(hash));
      localStorage.setItem(key, JSON.stringify([...next].filter((h) => live.has(h))));
    } catch {
      /* private mode: hide for this visit only */
    }
  };

  if (!hidden) return null;
  const visible = notes.filter((n) => !hidden.has(hash(n)));
  const hiddenCount = notes.length - visible.length;

  if (!visible.length)
    return hiddenCount ? (
      <p className="text-xs text-slate-500">
        {hiddenCount} note(s) hidden.{" "}
        <button type="button" onClick={() => save(new Set())} className="font-medium text-brand-700 hover:underline">
          Show again
        </button>
      </p>
    ) : null;

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-2 font-semibold text-amber-700">
          <AlertTriangle className="h-4 w-4" aria-hidden /> {title} ({visible.length}) — does not stop publishing
        </p>
        <button
          type="button"
          onClick={() => save(new Set([...hidden, ...notes.map(hash)]))}
          className="ml-auto rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100"
        >
          Hide all
        </button>
      </div>
      <ul className="space-y-2">
        {visible.map((n) => (
          <li key={hash(n)} className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/60 py-2 pl-3 pr-1.5 text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span className="flex-1">{n}</span>
            <button
              type="button"
              onClick={() => save(new Set([...hidden, hash(n)]))}
              className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-amber-700 hover:bg-amber-100"
              aria-label="Hide this note"
              title="Hide (will not show again)"
            >
              <X className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
      {hiddenCount > 0 && (
        <p className="mt-2 text-xs text-slate-500">
          {hiddenCount} more hidden.{" "}
          <button type="button" onClick={() => save(new Set())} className="font-medium text-brand-700 hover:underline">
            Show again
          </button>
        </p>
      )}
    </div>
  );
}
