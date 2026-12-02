"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export default function ConsoleError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Card className="mx-auto mt-10 max-w-lg p-8 text-center">
      <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" aria-hidden />
      <h1 className="mt-4 text-lg font-semibold">That action could not be completed</h1>
      <p className="mt-2 text-sm text-slate-600">
        {process.env.NODE_ENV === "development" ? error.message : "The request was rejected or failed. Check the page for validation issues and try again."}
      </p>
      {error.digest && <p className="mt-2 font-mono text-xs text-slate-400">Ref: {error.digest}</p>}
      <Button className="mt-6" onClick={reset}>Try again</Button>
    </Card>
  );
}
