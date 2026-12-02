"use client";

import { useEffect, useState, useTransition } from "react";
import { Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { quickDecision } from "./actions";

const TONES: Record<string, string> = {
  UNDECIDED: "bg-white text-slate-700 ring-slate-300",
  SELECTED: "bg-emerald-50 text-emerald-800 ring-emerald-400",
  CONDITIONALLY_SELECTED: "bg-amber-50 text-amber-800 ring-amber-400",
  ON_HOLD: "bg-sky-50 text-sky-800 ring-sky-400",
  REJECTED: "bg-red-50 text-red-800 ring-red-400",
};

/** Inline HR decision. Controlled value, so it always shows what is saved. */
export function DecisionSelect({
  attemptId,
  candidateId,
  current,
  disabled,
}: {
  attemptId: string;
  candidateId: string;
  current: string;
  disabled?: boolean;
}) {
  const [value, setValue] = useState(current);
  const [saved, setSaved] = useState(current);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    setValue(current);
    setSaved(current);
  }, [current]);

  function change(next: string) {
    let reason = "";
    if (next === "REJECTED") {
      reason = window.prompt("Reason for rejection (required):") ?? "";
      if (reason.trim().length < 3) return;
    }
    setValue(next);
    setMsg(null);
    start(async () => {
      const r = await quickDecision(attemptId, candidateId, next, reason);
      if (r.error) {
        setValue(saved);
        setMsg({ ok: false, text: r.error });
      } else {
        setSaved(next);
        setMsg({ ok: true, text: "Saved" });
        setTimeout(() => setMsg(null), 2000);
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex items-center gap-1.5">
        <select
          value={value}
          disabled={disabled || pending}
          aria-label="HR decision"
          title={disabled ? "Available after evaluation is complete" : "Change decision"}
          onChange={(e) => change(e.target.value)}
          className={cn(
            "h-8 w-40 rounded-md px-2 text-xs font-semibold ring-1 ring-inset focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-60",
            TONES[value] ?? TONES.UNDECIDED,
          )}
        >
          <option value="UNDECIDED">Undecided</option>
          <option value="SELECTED">Selected</option>
          <option value="CONDITIONALLY_SELECTED">Conditionally selected</option>
          <option value="ON_HOLD">On hold</option>
          <option value="REJECTED">Rejected</option>
        </select>
        {pending && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" aria-hidden />}
        {msg?.ok && !pending && <Check className="h-4 w-4 text-emerald-600" aria-label="Saved" />}
      </div>
      {msg && !msg.ok && <span className="max-w-[10rem] text-[11px] text-red-600">{msg.text}</span>}
    </div>
  );
}
