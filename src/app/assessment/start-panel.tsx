"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
      if (data.code === "ALREADY_SUBMITTED") return router.replace(paths.submitted);
      setError(data.error ?? "Could not start the assessment.");
    } catch {
      setError("Network error. Check your connection and try again.");
    }
    setBusy(false);
  }

  return (
    <Card className="mt-6 p-6">
      {error && <div className="mb-4"><FormAlert>{error}</FormAlert></div>}
      <div className={ack ? "rounded-lg border-2 border-emerald-300 bg-emerald-50 p-3" : "attention rounded-lg border-2 bg-amber-50 p-3"}>
      <Checkbox
        checked={ack}
        onChange={(e) => setAck(e.target.checked)}
        label="I have read and understood the instructions. I will attempt the assessment on my own without external help."
      />
      </div>
      <Button size="lg" className="mt-5 w-full sm:w-auto" disabled={!ack || busy} onClick={start}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
        Start assessment
      </Button>
    </Card>
  );
}
