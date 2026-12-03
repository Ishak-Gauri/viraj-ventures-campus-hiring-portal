"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { FileText, Flag, Loader2, SlidersHorizontal, Sparkles, Upload, X } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn, titleCase } from "@/lib/utils";

interface Result {
  created: { id: string; stem: string; flags: string[] }[];
  rejected: { stem: string; reason: string }[];
  model: string;
  file?: { name: string; pages?: number; chars: number; truncated: boolean };
}

type Mode = "topic" | "file";

interface PromptOpts {
  audience: string;
  cognitive: string;
  style: string;
  explanation: string;
  temperature: number;
}

/** Ready-made prompt-engineering templates. "Custom" keeps whatever you set. */
const PRESETS: { id: string; label: string; hint: string; opts: Omit<PromptOpts, "temperature"> & { temperature: number | null } }[] = [
  { id: "standard", label: "Standard campus test", hint: "Clear concept questions for freshers", opts: { audience: "FRESHER", cognitive: "UNDERSTAND", style: "CONCEPT", explanation: "SHORT", temperature: null } },
  { id: "practical", label: "Practical / scenario", hint: "Real work situations, apply the concept", opts: { audience: "FRESHER", cognitive: "APPLY", style: "SCENARIO", explanation: "SHORT", temperature: 0.7 } },
  { id: "code", label: "Code output & debugging", hint: "Short code snippets, predict output / find bug", opts: { audience: "FRESHER", cognitive: "ANALYZE", style: "CODE", explanation: "DETAILED", temperature: 0.4 } },
  { id: "aptitude", label: "Aptitude (numbers)", hint: "Calculation questions with exact answers", opts: { audience: "FRESHER", cognitive: "APPLY", style: "NUMERICAL", explanation: "DETAILED", temperature: 0.3 } },
  { id: "screening", label: "Tough screening", hint: "Case studies that need judgement", opts: { audience: "JUNIOR", cognitive: "ANALYZE", style: "CASE_STUDY", explanation: "DETAILED", temperature: 0.8 } },
  { id: "recall", label: "Quick basics check", hint: "Short recall of facts and terms", opts: { audience: "FRESHER", cognitive: "RECALL", style: "CONCEPT", explanation: "SHORT", temperature: 0.5 } },
];

const LABELS: Record<string, Record<string, string>> = {
  audience: { FRESHER: "Freshers (no experience)", JUNIOR: "Junior (0–2 years)", EXPERIENCED: "Experienced (2+ years)" },
  cognitive: { ANY: "Mixed (AI decides)", RECALL: "Remember facts", UNDERSTAND: "Understand / explain", APPLY: "Apply to a problem", ANALYZE: "Analyse / debug / judge" },
  style: { ANY: "Mixed (AI decides)", CONCEPT: "Direct concept questions", SCENARIO: "Workplace scenarios", CODE: "Code snippets", NUMERICAL: "Numerical / calculation", CASE_STUDY: "Mini case study" },
  explanation: { SHORT: "Short (why the answer is right)", DETAILED: "Detailed (why each option is right/wrong)" },
};
const tempWord = (t: number) => (t <= 0.3 ? "very consistent" : t <= 0.6 ? "balanced, safe" : t <= 0.9 ? "balanced, more variety" : t <= 1.3 ? "creative" : "very creative (may be less accurate)");
const ACCEPT = ".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain";

export function GenerateForm({ roles, defaultTemperature = 0.7 }: { roles: { id: string; name: string }[]; defaultTemperature?: number }) {
  const [mode, setMode] = useState<Mode>("topic");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [type, setType] = useState("SINGLE_CHOICE");
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const [preset, setPreset] = useState("standard");
  const [opts, setOpts] = useState<PromptOpts>({ ...PRESETS[0].opts, temperature: defaultTemperature });
  const setOpt = <K extends keyof PromptOpts>(k: K, v: PromptOpts[K]) => {
    setPreset("custom");
    setOpts((o) => ({ ...o, [k]: v }));
  };
  const applyPreset = (id: string) => {
    setPreset(id);
    const p = PRESETS.find((x) => x.id === id);
    if (p) setOpts({ ...p.opts, temperature: p.opts.temperature ?? defaultTemperature });
  };

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      let res: Response;
      if (mode === "file") {
        if (!file) {
          setError("Choose a PDF or Word file first.");
          setBusy(false);
          return;
        }
        fd.set("file", file);
        res = await fetch("/api/ai/generate-from-file", { method: "POST", body: fd });
      } else {
        res = await fetch("/api/ai/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(Object.fromEntries(fd)),
        });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error ?? "Generation failed");
      else setResult(data);
    } catch {
      setError("Network error — please retry.");
    }
    setBusy(false);
  }

  function pick(f: File | undefined | null) {
    if (!f) return;
    if (f.size > 15 * 1024 * 1024) return setError("File is larger than 15 MB.");
    setError(null);
    setFile(f);
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[460px_minmax(0,1fr)]">
      <Card>
        <CardHeader title="Generation settings" />
        <div className="grid grid-cols-2 gap-1 border-b border-slate-200 bg-slate-50 p-1" role="tablist">
          {(
            [
              ["topic", "From topic", Sparkles],
              ["file", "From document (PDF / Word)", FileText],
            ] as const
          ).map(([k, label, Icon]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={mode === k}
              onClick={() => setMode(k)}
              className={cn(
                "flex items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition",
                mode === k ? "bg-ink text-brand-300 shadow-sm" : "text-slate-600 hover:bg-white",
              )}
            >
              <Icon className="h-4 w-4" aria-hidden /> {label}
            </button>
          ))}
        </div>
        <CardBody>
          <form onSubmit={onSubmit} className="space-y-4">
            {error && <FormAlert>{error}</FormAlert>}

            {mode === "file" && (
              <div>
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDrag(true);
                  }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDrag(false);
                    pick(e.dataTransfer.files?.[0]);
                  }}
                  onClick={() => fileInput.current?.click()}
                  className={cn(
                    "flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-4 py-8 text-center transition",
                    drag ? "border-brand-500 bg-brand-50" : "border-slate-300 bg-slate-50 hover:border-brand-400",
                  )}
                >
                  <Upload className="h-7 w-7 text-brand-600" aria-hidden />
                  <p className="mt-2 text-sm font-medium text-slate-800">Drop a file here or click to choose</p>
                  <p className="mt-1 text-xs text-slate-500">PDF, Word (.docx) or text · up to 15 MB · text-based PDFs (not scanned images)</p>
                  <input ref={fileInput} type="file" accept={ACCEPT} className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
                </div>
                {file && (
                  <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <FileText className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                      <span className="break-all">{file.name}</span>
                      <span className="shrink-0 text-xs text-slate-500">({(file.size / 1024 / 1024).toFixed(1)} MB)</span>
                    </span>
                    <button type="button" onClick={() => setFile(null)} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Remove file">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            )}

            <Field label="Job role (question bank)" htmlFor="jobRoleId" required hint="Generated questions are saved into this role's bank only.">
              <Select id="jobRoleId" name="jobRoleId" required defaultValue="">
                <option value="" disabled>Select job role…</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </Select>
            </Field>
            {roles.length === 0 && (
              <FormAlert>
                No job roles yet. <Link href="/console/banks" className="font-medium underline">Create a role bank</Link> first.
              </FormAlert>
            )}
            <div className="grid grid-cols-2 gap-4">
              <Field label="Subject / section" htmlFor="subject" required={mode === "topic"}>
                <Input id="subject" name="subject" required={mode === "topic"} placeholder={mode === "file" ? "Auto: General" : "Technical"} />
              </Field>
              <Field label="Topic" htmlFor="topic" required={mode === "topic"}>
                <Input id="topic" name="topic" required={mode === "topic"} placeholder={mode === "file" ? "Auto: file name" : "SQL joins"} />
              </Field>
              <Field label="Question type" htmlFor="type" required>
                <Select id="type" name="type" value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="SINGLE_CHOICE">Single choice</option>
                  <option value="MULTIPLE_CHOICE">Multiple choice</option>
                  <option value="TRUE_FALSE">True / False</option>
                  <option value="SUBJECTIVE">Subjective</option>
                </Select>
              </Field>
              <Field label="Difficulty" htmlFor="difficulty" required>
                <Select id="difficulty" name="difficulty" defaultValue="MEDIUM">
                  <option value="EASY">Easy</option>
                  <option value="MEDIUM">Medium</option>
                  <option value="HARD">Hard</option>
                </Select>
              </Field>
              <Field label="Number of questions" htmlFor="count" required hint="Limit is set in Settings → AI">
                <Input id="count" name="count" type="number" min={1} max={200} defaultValue={mode === "file" ? 10 : 5} key={mode} required />
              </Field>
              <Field label="Marks each" htmlFor="marks" required>
                <Input id="marks" name="marks" type="number" min={0.25} step={0.25} defaultValue={type === "SUBJECTIVE" ? 5 : 1} key={type} required />
              </Field>
            </div>
            <div className="rounded-xl border border-brand-200 bg-brand-50/40 p-4">
              <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
                <SlidersHorizontal className="h-4 w-4 text-brand-700" aria-hidden /> Prompt settings
              </p>
              <Field label="Template" htmlFor="preset" hint={PRESETS.find((p) => p.id === preset)?.hint ?? "Your own settings"}>
                <Select id="preset" value={preset} onChange={(e) => applyPreset(e.target.value)}>
                  {PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                  <option value="custom">Custom</option>
                </Select>
              </Field>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {(["audience", "cognitive", "style", "explanation"] as const).map((k) => (
                  <Field key={k} label={{ audience: "Candidate level", cognitive: "Thinking level", style: "Question style", explanation: "Answer explanation" }[k]} htmlFor={k}>
                    <Select id={k} name={k} value={opts[k]} onChange={(e) => setOpt(k, e.target.value)}>
                      {Object.entries(LABELS[k]).map(([v, l]) => (
                        <option key={v} value={v}>{l}</option>
                      ))}
                    </Select>
                  </Field>
                ))}
              </div>
              <Field label={`Temperature: ${opts.temperature.toFixed(1)} — ${tempWord(opts.temperature)}`} htmlFor="temperature" className="mt-3" hint={`Lower = safer, more similar questions. Higher = more variety. Default from Settings: ${defaultTemperature}`}>
                <div className="flex items-center gap-3">
                  <input
                    id="temperature"
                    type="range"
                    min={0}
                    max={2}
                    step={0.1}
                    value={opts.temperature}
                    onChange={(e) => setOpt("temperature", Number(e.target.value))}
                    className="w-full accent-brand-600"
                  />
                  <input type="hidden" name="temperature" value={opts.temperature} />
                  <button type="button" className="shrink-0 text-xs font-medium text-brand-700 hover:underline" onClick={() => setOpt("temperature", defaultTemperature)}>
                    Reset
                  </button>
                </div>
              </Field>
              <Field label="Avoid (optional)" htmlFor="avoid" className="mt-3" hint="Topics or question kinds you do NOT want, e.g. dates, trick questions, specific brands">
                <Input id="avoid" name="avoid" maxLength={1000} placeholder="e.g. history dates, trick questions" />
              </Field>
              <p className="mt-3 rounded-md bg-white px-3 py-2 text-xs leading-relaxed text-slate-600 ring-1 ring-slate-200">
                <b>The AI will be told:</b> write for {LABELS.audience[opts.audience].toLowerCase()}, {LABELS.cognitive[opts.cognitive].toLowerCase()},{" "}
                {LABELS.style[opts.style].toLowerCase()}, {opts.explanation === "DETAILED" ? "detailed" : "short"} explanations. Plus the fixed safety rules: clear and unambiguous,
                no bias, no duplicates, one correct key.
              </p>
            </div>

            <Field label={mode === "file" ? "Extra instructions (optional)" : "Context / instructions"} htmlFor="context" hint={mode === "file" ? "e.g. Focus on chapter 3, avoid dates" : "Syllabus notes, role requirements, style guidance…"}>
              <Textarea id="context" name="context" rows={4} maxLength={4000} />
            </Field>
            <input type="hidden" name="language" value="en" />
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {busy ? (mode === "file" ? "Reading document & generating…" : "Generating…") : "Generate draft questions"}
            </Button>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Results" description={result ? `Model: ${result.model}` : "Generated drafts appear here. Review, edit and approve them in the Question bank."} />
        <CardBody>
          {!result ? (
            <p className="text-sm text-slate-500">Nothing generated yet.</p>
          ) : (
            <div className="space-y-3">
              {result.file && (
                <FormAlert tone="info">
                  Read <b>{result.file.name}</b>
                  {result.file.pages ? ` · ${result.file.pages} page(s)` : ""} · {result.file.chars.toLocaleString()} characters
                  {result.file.truncated && " · long document: the first ~60,000 characters were used"}
                </FormAlert>
              )}
              <FormAlert tone="success">{result.created.length} draft question(s) saved. Open each to edit, then approve or reject.</FormAlert>
              <ol className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                {result.created.map((q, i) => (
                  <li key={q.id}>
                    <Link href={`/console/questions/${q.id}`} className="block px-4 py-3 hover:bg-brand-50/50">
                      <p className="text-sm text-slate-900">
                        <span className="mr-2 font-semibold text-slate-400">{i + 1}.</span>
                        {q.stem}
                      </p>
                      {q.flags.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {q.flags.map((f) => (
                            <Badge key={f} tone="amber"><Flag className="h-3 w-3" /> {titleCase(f)}</Badge>
                          ))}
                        </div>
                      )}
                    </Link>
                  </li>
                ))}
              </ol>
              {result.rejected.length > 0 && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                  <p className="font-medium">{result.rejected.length} generated item(s) failed validation and were discarded:</p>
                  <ul className="mt-1 list-disc pl-5">
                    {result.rejected.map((r, i) => (
                      <li key={i}>{r.stem.slice(0, 120)} — {r.reason}</li>
                    ))}
                  </ul>
                </div>
              )}
              <Link href="/console/questions?status=DRAFT&source=AI" className="inline-block text-sm font-medium text-brand-700 hover:underline">
                Review all AI drafts in the Question bank →
              </Link>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
