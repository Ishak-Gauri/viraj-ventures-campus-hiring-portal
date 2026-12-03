"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";

/** Success messages: close button + disappear by themselves after a few seconds. */
export function AutoHide({ children, className, ms = 6000, signature = "" }: { children: React.ReactNode; className: string; ms?: number; signature?: string }) {
  const [show, setShow] = useState(true);
  const memo = `cr:msg-closed:${typeof window !== "undefined" ? window.location.pathname : ""}:${signature}`;
  const hide = () => {
    setShow(false);
    try {
      sessionStorage.setItem(memo, String(Date.now()));
    } catch {}
  };
  useEffect(() => {
    // Same message closed moments ago (e.g. the page re-rendered) → keep it closed.
    try {
      const at = Number(sessionStorage.getItem(memo) ?? 0);
      if (signature && Date.now() - at < 120_000) {
        setShow(false);
        return;
      }
    } catch {}
    setShow(true);
    const t = setTimeout(hide, ms);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, ms]); // re-show only when the message text changes
  if (!show) return null;
  return (
    <div role="status" className={className}>
      <div className="flex items-start gap-2">
        <div className="flex-1">{children}</div>
        <button type="button" onClick={hide} className="-mr-1 grid h-6 w-6 shrink-0 place-items-center rounded-md opacity-70 hover:bg-black/5 hover:opacity-100" aria-label="Close message">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
