"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, X } from "lucide-react";

function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/**
 * A card the user can close with ✕. Closing is remembered in this browser, so it stays closed
 * after refresh. It opens again only when its content changes (different `signature`).
 */
export function DismissibleCard({
  storageKey,
  signature,
  collapsedText,
  children,
}: {
  storageKey: string;
  signature: string;
  collapsedText: string;
  children: React.ReactNode;
}) {
  const key = `cr:hidden-card:${storageKey}`;
  const sig = hash(signature);
  const [closed, setClosed] = useState<boolean | null>(null);

  useEffect(() => {
    try {
      setClosed(localStorage.getItem(key) === sig);
    } catch {
      setClosed(false);
    }
  }, [key, sig]);

  const set = (v: boolean) => {
    setClosed(v);
    try {
      if (v) localStorage.setItem(key, sig);
      else localStorage.removeItem(key);
    } catch {
      /* private mode */
    }
  };

  if (closed === null) return null; // read storage first — no flash on refresh
  if (closed)
    return (
      <div className="mb-6 flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-4 py-2.5 text-sm text-emerald-800">
        <CheckCircle2 className="h-4 w-4" aria-hidden /> {collapsedText}
        <button type="button" onClick={() => set(false)} className="ml-auto text-xs font-medium text-brand-700 hover:underline">
          Show details
        </button>
      </div>
    );
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => set(true)}
        className="absolute right-3 top-3 z-10 grid h-8 w-8 place-items-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        aria-label="Close"
        title="Close (stays closed after refresh)"
      >
        <X className="h-4 w-4" />
      </button>
      {children}
    </div>
  );
}
