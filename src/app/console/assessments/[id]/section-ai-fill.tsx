"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { SectionPicker } from "@/app/console/questions/section-picker";
import { CheckCircle2, FileText, Loader2, Sparkles, Upload, X } from "lucide-react";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PromptSettings } from "@/components/prompt-settings";

const ACCEPT = ".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain";

type Need = { EASY: number; MEDIUM: number; HARD: number; any: number };

/**
 * AI question generator panel (prompt or PDF/Word). Questions always go into ONE job-role bank:
 *  - with sectionId → the assessment's role bank, and are added to that section's pool
 *  - with jobRoleId → that role bank
 */
export function AiQuestionPanel({
  title,
  roleName,
  jobRoleId,
  sectionId,
  subjectDefault,
  sectionLocked = false,
  need,
  defaultMarks = 1,
  defaultTemperature = 0.7,
}: {
  title: string;
  roleName?: string | null;
  jobRoleId?: string;
  sectionId?: string;
  /** The section the questions go into (pre-filled) */
  subjectDefault: string;
  /** Filling one test-paper section: the section can't be changed */
  sectionLocked?: boolean;
  need?: Need;
  defaultMarks?: number;
  defaultTemperature?: number;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"topic" | "file">("topic");
  const [type, setType] = useState("SINGLE_CHOICE");
  const [difficulty, setDifficulty] = useState(need && need.EASY + need.MEDIUM + need.HARD > 0 ? "MIX" : "MEDIUM");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const uid = sectionId ?? jobRoleId ?? "x";
  // One field: the section (e.g. Aptitude). It is also the topic the AI writes about.
  const [section, setSection] = useState(subjectDefault);

  const needMix = need && need.EASY + need.MEDIUM + need.HARD > 0;
  const shortfall = need ? (needMix ? need.EASY + need.MEDIUM + need.HARD : need.any) : null;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (sectionId) fd.set("sectionId", sectionId);
    if (jobRoleId) fd.set("jobRoleId", jobRoleId);
    const sec = section.trim();
    if (!sec) {
      setError("Enter the section, e.g. Aptitude, Technical or Logical reasoning.");
      return;
    }
    fd.set("subject", sec);
    fd.set("topic", sec);
    setBusy(true);
    setError(null);
    setDone(null);
    try {
      let res: Response;
      if (mode === "file") {
        if (!file) throw new Error("Choose a PDF or Word file first.");
        fd.set("file", file);
        res = await fetch("/api/ai/generate-from-file", { method: "POST", body: fd });
      } else {
        const body = Object.fromEntries(fd) as Record<string, unknown>;
        body.autoApprove = fd.get("autoApprove") === "on";
        res = await fetch("/api/ai/generate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Generation failed");
      setDone(
        (data.reused ? `${data.reused} ready question(s) reused from the bank (no AI cost) · ` : "") +
        `${data.created.length} new question(s) added to the ${roleName ?? "role"} bank` +
          (sectionId ? ` · ${data.attached} added to this section` : "") +
          (data.approved ? ` · ${data.approved} approved` : " · approve them before use") +
          (data.rejected?.length ? ` · ${data.rejected.length} discarded` : "") +
          ".",
      );
      setFile(null);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Generation failed");
    }
    setBusy(false);
  }

  return (
    <div className="overflow-hidden rounded-xl border border-brand-300 bg-gradient-to-b from-brand-50/70 to-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-brand-200 px-4 py-3">
        <div>
          <p className="flex flex-wrap items-center gap-2 font-semibold text-slate-900">
            <Sparkles className="h-4 w-4 text-brand-600" aria-hidden /> {title}
            {roleName ? <Badge tone="brand">{roleName} bank</Badge> : <Badge tone="red">No job role</Badge>}
          </p>
          {need && (
            <p className="text-xs text-slate-600">
              {shortfall && shortfall > 0
                ? `Still needed: ${needMix ? `${need.EASY} easy · ${need.MEDIUM} medium · ${need.HARD} hard` : `${need.any} question(s)`}`
                : "Pool has enough approved questions — you can still add more for variety."}
            </p>
          )}
        </div>
        <div className="flex rounded-lg bg-white p-0.5 ring-1 ring-slate-200" role="tablist">
          {(
            [
              ["topic", "AI from prompt", Sparkles],
              ["file", "AI from PDF / Word", FileText],
            ] as const
          ).map(([k, l, I]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={mode === k}
              onClick={() => setMode(k)}
              className={cn("flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium", mode === k ? "bg-ink text-brand-300" : "text-slate-600 hover:bg-slate-50")}
            >
              <I className="h-3.5 w-3.5" aria-hidden /> {l}
            </button>
          ))}
        </div>
      </div>

      {!roleName ? (
        <p className="p-4 text-sm text-red-700">Assign a job role first (assessment Settings → Job role). Questions are always stored in a role bank.</p>
      ) : (
        <form onSubmit={submit} className="space-y-4 p-4">
          {error && <FormAlert>{error}</FormAlert>}
          {done && (
            <FormAlert tone="success">
              <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" /> {done}</span>
            </FormAlert>
          )}

          {mode === "file" && (
            <div>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) setFile(f);
                }}
                className="flex w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 bg-white px-4 py-6 text-center hover:border-brand-400"
              >
                <Upload className="h-6 w-6 text-brand-600" aria-hidden />
                <span className="mt-1.5 text-sm font-medium text-slate-800">Drop a PDF / Word file or click to choose</span>
                <span className="text-xs text-slate-500">Questions are created only from this document · up to 15 MB · text-based PDFs</span>
              </button>
              <input ref={fileRef} type="file" accept={ACCEPT} className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              {file && (
                <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                  <span className="flex items-center gap-2 break-all"><FileText className="h-4 w-4 shrink-0 text-brand-600" /> {file.name}</span>
                  <button type="button" onClick={() => setFile(null)} aria-label="Remove file" className="rounded p-1 text-slate-400 hover:bg-slate-100"><X className="h-4 w-4" /></button>
                </div>
              )}
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field
              label="Section"
              htmlFor={sectionLocked ? `sb-${uid}` : "subject"}
              required
              className="sm:col-span-2"
              hint={sectionLocked ? "Questions are written for this section only." : "Questions are written for this section only, e.g. Aptitude, Logical reasoning, Technical."}
            >
              {sectionLocked || !jobRoleId ? (
                <Input id={`sb-${uid}`} value={section} onChange={(e) => setSection(e.target.value)} readOnly={sectionLocked} required maxLength={120} placeholder="e.g. Aptitude" className={sectionLocked ? "bg-slate-50" : undefined} />
              ) : (
                <SectionPicker roleId={jobRoleId} value={section} onChange={setSection} />
              )}
            </Field>
            <Field label="Question type" htmlFor={`ty-${uid}`}>
              <Select id={`ty-${uid}`} name="type" value={type} onChange={(e) => setType(e.target.value)}>
                <option value="SINGLE_CHOICE">Single choice</option>
                <option value="MULTIPLE_CHOICE">Multiple choice</option>
                <option value="TRUE_FALSE">True / False</option>
                <option value="SUBJECTIVE">Subjective</option>
              </Select>
            </Field>
            <Field label="Marks each" htmlFor={`mk-${uid}`}>
              <Input id={`mk-${uid}`} name="marks" type="number" min={0.25} step={0.25} defaultValue={type === "SUBJECTIVE" ? 5 : defaultMarks} key={type} />
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Difficulty" htmlFor={`df-${uid}`}>
              <Select id={`df-${uid}`} name="difficulty" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
                <option value="MIX">Mix (easy + medium + hard)</option>
                <option value="EASY">Easy only</option>
                <option value="MEDIUM">Medium only</option>
                <option value="HARD">Hard only</option>
              </Select>
            </Field>
            {difficulty === "MIX" ? (
              (["EASY", "MEDIUM", "HARD"] as const).map((d) => (
                <Field key={d} label={`${d.charAt(0)}${d.slice(1).toLowerCase()}`} htmlFor={`${d}-${uid}`}>
                  <Input id={`${d}-${uid}`} name={d.toLowerCase()} type="number" min={0} max={100} defaultValue={needMix ? need![d] : d === "MEDIUM" ? 5 : 3} />
                </Field>
              ))
            ) : (
              <Field label="Number of questions" htmlFor={`ct-${uid}`}>
                <Input id={`ct-${uid}`} name="count" type="number" min={1} max={200} defaultValue={Math.max(1, Math.min(25, need?.any || 5))} />
              </Field>
            )}
          </div>

          <PromptSettings collapsible idPrefix={`ai-${uid}`} defaultTemperature={defaultTemperature} />

          <Field label={mode === "file" ? "Extra instructions (optional)" : "Prompt / instructions"} htmlFor={`ctx-${uid}`}>
            <Textarea
              id={`ctx-${uid}`}
              name="context"
              rows={3}
              maxLength={4000}
              placeholder={
                mode === "file"
                  ? "e.g. Focus on chapter 3 only, avoid dates"
                  : "e.g. Fresher level. Cover React state, props, useEffect and REST basics. Include a short code snippet where useful."
              }
            />
          </Field>
          <input type="hidden" name="language" value="en" />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <label className="flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" name="autoApprove" defaultChecked={!!sectionId} className="mt-0.5 h-4 w-4 accent-brand-600" />
              <span>
                <b>Auto-approve</b> generated questions <span className="text-slate-500">(you can still edit or reject them later)</span>
              </span>
            </label>
            <Button type="submit" disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {busy ? (mode === "file" ? "Reading file & generating…" : "Generating…") : sectionId ? "Generate & add to section" : "Generate into bank"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}

/** Section wrapper (assessment page). */
export function SectionAiFill({
  sectionId,
  sectionTitle,
  need,
  defaultMarks,
  roleName,
  defaultTemperature,
}: {
  sectionId: string;
  sectionTitle: string;
  need: Need;
  defaultMarks: number;
  roleName?: string | null;
  defaultTemperature?: number;
}) {
  return (
    <AiQuestionPanel
      title="Fill this section with AI"
      roleName={roleName}
      sectionId={sectionId}
      subjectDefault={sectionTitle}
      sectionLocked
      need={need}
      defaultMarks={defaultMarks}
      defaultTemperature={defaultTemperature}
    />
  );
}
