"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

/** Success messages: close button + disappear by themselves after a few seconds. */
export function AutoHide({ children, className, ms = 6000, signature = "" }: { children: React.ReactNode; className: string; ms?: number; signature?: string }) {
  const [show, setShow] = useState(true);
  useEffect(() => {
    setShow(true);
    const t = setTimeout(() => setShow(false), ms);
    return () => clearTimeout(t);
  }, [signature, ms]); // re-show only when the message text changes
  if (!show) return null;
  return (
    <div role="status" className={className}>
      <div className="flex items-start gap-2">
        <div className="flex-1">{children}</div>
        <button type="button" onClick={() => setShow(false)} className="-mr-1 grid h-6 w-6 shrink-0 place-items-center rounded-md opacity-70 hover:bg-black/5 hover:opacity-100" aria-label="Close message">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
