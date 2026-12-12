"use client";

import { useEffect, useState } from "react";
import { Check, Copy, ExternalLink, Mail, MessageCircle, Share2 } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";

/**
 * "Share" button for a drive's candidate link. Opens a small dialog with the full link and
 * Copy, WhatsApp, Email, Open and (on phones) the system share sheet. A dialog, not a dropdown,
 * so it is never cut off inside a scrolling table.
 */
export function ShareLink({ path, title, live = true }: { path: string; title: string; live?: boolean }) {
  const [open, setOpen] = useState(false);
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => {
    setOrigin(window.location.origin);
    setCanShare(typeof navigator !== "undefined" && typeof navigator.share === "function");
  }, []);
  const url = `${origin}${path}`;
  const message = `${title}: register and take the online test here — ${url}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const t = document.createElement("textarea");
      t.value = url;
      document.body.appendChild(t);
      t.select();
      document.execCommand("copy");
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const tile = "flex flex-col items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-3 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50";
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={url || path}
        className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
      >
        <Share2 className="h-3.5 w-3.5" aria-hidden /> Share
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Share candidate link" size="sm">
        <p className="text-sm text-slate-600">
          Send this link to the college placement cell. Students open it to register for <b className="font-semibold text-slate-900">{title}</b>.
        </p>
        {!live && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">This drive is not accepting students right now. Open it first, or they will see a closed page.</p>}
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 p-1.5 pl-3">
          <span className="min-w-0 flex-1 truncate font-mono text-sm text-slate-800" title={url}>{url || path}</span>
          <button
            type="button"
            onClick={copy}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-3 text-xs font-semibold transition",
              copied ? "bg-emerald-600 text-white" : "bg-ink text-brand-300 hover:bg-[#1f1d1a]",
            )}
          >
            {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <div className={cn("mt-4 grid gap-2", canShare ? "grid-cols-4" : "grid-cols-3")}>
          <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer" className={tile}>
            <MessageCircle className="h-5 w-5 text-emerald-600" aria-hidden /> WhatsApp
          </a>
          <a href={`mailto:?subject=${encodeURIComponent(`${title} — registration link`)}&body=${encodeURIComponent(message)}`} className={tile}>
            <Mail className="h-5 w-5 text-sky-600" aria-hidden /> Email
          </a>
          <a href={path} target="_blank" rel="noreferrer" className={tile}>
            <ExternalLink className="h-5 w-5 text-slate-600" aria-hidden /> Open
          </a>
          {canShare && (
            <button type="button" onClick={() => navigator.share({ title, text: message, url }).catch(() => {})} className={tile}>
              <Share2 className="h-5 w-5 text-brand-700" aria-hidden /> More
            </button>
          )}
        </div>
      </Modal>
    </>
  );
}
