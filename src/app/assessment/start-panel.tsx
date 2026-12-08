"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, FormAlert } from "@/components/ui/form";
import type { CandidatePaths } from "@/lib/candidate-urls";

export function StartPanel({ paths }: { paths: CandidatePaths }) {
  const router = useRouter();
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/attempt/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acknowledged: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) return router.replace(paths.take);
      if (data.code === "ALREADY_SUBMITTED")
        return router.replace(paths.submitted);
      setError(data.error ?? "Could not start the assessment.");
    } catch {
      setError("Network error. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
      <div className="bg-ink px-5 py-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-300">
          Ready to begin?
        </p>
        <p className="mt-1 text-sm text-slate-300">
          The timer starts as soon as you click Start.
        </p>
      </div>
      <div className="p-5">
        {error && (
          <div className="mb-4">
            <FormAlert>{error}</FormAlert>
          </div>
        )}
        {/* Until ticked: same blinking yellow notice as the instructions. Once ticked: calm green. */}
        <div
          className={
            ack
              ? "rounded-xl border-2 border-emerald-300 bg-emerald-50 p-3"
              : "notice-amber rounded-xl border-2 p-3 text-amber-950"
          }
        >
          <Checkbox
            checked={ack}
            onChange={(e) => setAck(e.target.checked)}
            label="I have read and understood the instructions. I will attempt the assessment on my own without external help."
          />
        </div>
        <Button
          size="lg"
          className="mt-4 w-full"
          disabled={!ack || busy}
          onClick={start}
        >
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Play className="h-4 w-4" aria-hidden />
          )}
          Start assessment
        </Button>
        {!ack && (
          <p className="mt-2 text-center text-xs text-slate-500">
            Tick the box above to enable Start.
          </p>
        )}
      </div>
    </div>
  );
}
