"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, Search, AlertTriangle } from "lucide-react";

type Job = { chosen: string; allowed: boolean; inUse: string };
type Result = { models: string[]; generation: Job; evaluation: Job };

/** Put a model name into one of the model inputs of the settings form (they are uncontrolled). */
function fill(id: string, value: string) {
  const el = document.getElementById(id) as HTMLInputElement | null;
  if (!el) return;
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.focus();
}

/** "Show the models this key can use" — any of them can be picked for generation or evaluation. */
export function ModelChecker() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<Result | null>(null);

  async function check() {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/console/ai-models", { cache: "no-store" });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error ?? "Could not check the models.");
      setRes(data as Result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not check the models.");
    }
    setBusy(false);
  }

  const status = (label: string, j: Job) => (
    <li className="flex items-start gap-2">
      {j.allowed ? (
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden />
      ) : (
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden />
      )}
      <span>
        {label}: <b>{j.chosen}</b>{" "}
        {j.allowed
          ? "is allowed for this key."
          : j.inUse !== j.chosen
            ? <>is not allowed for this key — <b>{j.inUse}</b> is being used instead. Pick a model below to choose it yourself.</>
            : "is not in this key's list — the app will switch to an allowed model automatically. Pick one below to choose it yourself."}
      </span>
    </li>
  );

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">Models this OpenAI key can use</p>
          <p className="text-xs text-slate-500">
            Any of them works. If a chosen model is not allowed, the app switches to the best allowed one by itself.
          </p>
        </div>
        <button
          type="button"
          onClick={check}
          disabled={busy}
          className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Search className="h-4 w-4" aria-hidden />}
          {res ? "Check again" : "Show models"}
        </button>
      </div>

      {error && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}

      {res && (
        <div className="mt-4 space-y-3">
          <ul className="space-y-1.5 text-sm text-slate-700">
            {status("Generation", res.generation)}
            {status("Evaluation", res.evaluation)}
          </ul>
          {res.models.length ? (
            <div className="max-h-64 overflow-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-[#f8f1e3] text-left text-xs text-slate-600">
                  <tr>
                    <th className="border-r border-[#e6d9bf] px-3 py-2 font-semibold">Model</th>
                    <th className="px-3 py-2 text-right font-semibold">Use for</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {res.models.map((m) => (
                    <tr key={m}>
                      <td className="border-r border-slate-100 px-3 py-1.5 font-mono text-xs text-slate-800">{m}</td>
                      <td className="px-3 py-1.5 text-right">
                        <span className="inline-flex gap-1.5">
                          <button type="button" onClick={() => fill("aiGenerationModel", m)} className="rounded-md border border-slate-300 px-2 py-0.5 text-xs hover:bg-slate-50">
                            Generation
                          </button>
                          <button type="button" onClick={() => fill("aiEvaluationModel", m)} className="rounded-md border border-slate-300 px-2 py-0.5 text-xs hover:bg-slate-50">
                            Evaluation
                          </button>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-amber-700">This key's project has no chat models allowed. Allow models in platform.openai.com → Project → Limits.</p>
          )}
          <p className="text-xs text-slate-500">After picking, click <b>Save settings</b> at the bottom.</p>
        </div>
      )}
    </div>
  );
}
