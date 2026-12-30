"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, PencilLine, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, FormAlert } from "@/components/ui/form";
import type { CandidatePaths } from "@/lib/candidate-urls";

export function StartPanel({ paths, editHref }: { paths: CandidatePaths; editHref?: string }) {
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
      if (res.ok) {
        // This tab starts the test: opening it later in another tab / window counts as leaving.
        try {
          sessionStorage.setItem("cr:tab:fresh", "1");
        } catch {}
        return router.replace(paths.take);
      }
      if (data.code === "ALREADY_SUBMITTED")
        return router.replace(paths.submitted);
      setError(data.error ?? "Could not start the assessment.");
    } catch {
      setError("Network error. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[#e6d9bf] bg-[#fffcf6] shadow-[0_1px_2px_rgba(95,77,49,0.06),0_28px_56px_-32px_rgba(95,77,49,0.45)]">
      <div className="relative bg-ink bg-[radial-gradient(80%_120%_at_100%_0%,rgba(227,205,166,0.18),transparent_70%)] px-6 py-5">
        <span className="bg-gold-gradient absolute inset-x-0 top-0 h-1" aria-hidden />
        <p className="text-lg font-semibold tracking-tight text-white">Ready to begin?</p>
        <p className="mt-1 text-sm text-slate-400">The timer starts as soon as you click Start.</p>
      </div>
      <div className="p-6">
        {error && (
          <div className="mb-4">
            <FormAlert>{error}</FormAlert>
          </div>
        )}
        <div
          className={`rounded-xl border p-4 transition-colors ${
            ack ? "border-emerald-300 bg-emerald-50" : "border-brand-300 bg-brand-50"
          }`}
        >
          <Checkbox
            checked={ack}
            onChange={(e) => setAck(e.target.checked)}
            label="I have read and understood the instructions. I will attempt the assessment on my own without external help."
          />
        </div>
        <Button size="lg" className="mt-4 w-full" disabled={!ack || busy} onClick={start}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
          Start assessment
        </Button>
        <p className="mt-3 text-center text-xs text-stone-500">
          {ack ? "One attempt only. Do not refresh or leave the test page." : "Tick the box above to enable Start."}
        </p>
        {editHref && (
          <div className="mt-5 border-t border-[#efe5d1] pt-4 text-center">
            <p className="text-xs text-stone-500">Spotted a mistake in your name, e-mail or roll number?</p>
            <Link
              href={editHref}
              className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
            >
              <PencilLine className="h-4 w-4" aria-hidden /> Back — edit my details
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
