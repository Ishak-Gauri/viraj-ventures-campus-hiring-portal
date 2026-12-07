"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Field, Input, Select } from "@/components/ui/form";
import { EXPERIENCE_LEVELS, experienceLabel, experienceYears, levelForYears } from "@/lib/experience-levels";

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
  { id: "screening", label: "Tough screening", hint: "Case studies that need judgement", opts: { audience: "Y1", cognitive: "ANALYZE", style: "CASE_STUDY", explanation: "DETAILED", temperature: 0.8 } },
  { id: "recall", label: "Quick basics check", hint: "Short recall of facts and terms", opts: { audience: "FRESHER", cognitive: "RECALL", style: "CONCEPT", explanation: "SHORT", temperature: 0.5 } },
];

const LABELS: Record<string, Record<string, string>> = {
  cognitive: { ANY: "Mixed (AI decides)", RECALL: "Remember facts", UNDERSTAND: "Understand / explain", APPLY: "Apply to a problem", ANALYZE: "Analyse / debug / judge" },
  style: { ANY: "Mixed (AI decides)", CONCEPT: "Direct concept questions", SCENARIO: "Workplace scenarios", CODE: "Code snippets", NUMERICAL: "Numerical / calculation", CASE_STUDY: "Mini case study" },
  explanation: { SHORT: "Short (why the answer is right)", DETAILED: "Detailed (why each option is right/wrong)" },
};
const tempWord = (t: number) => (t <= 0.3 ? "very consistent" : t <= 0.6 ? "balanced, safe" : t <= 0.9 ? "balanced, more variety" : t <= 1.3 ? "creative" : "very creative (may be less accurate)");

/**
 * Standard prompt-engineering controls shared by the AI generator, section "Fill with AI"
 * and role-bank AI panels. Sends: audience, cognitive, style, explanation, avoid, temperature.
 */
export function PromptSettings({ defaultTemperature = 0.7, idPrefix = "ps", collapsible = false }: { defaultTemperature?: number; idPrefix?: string; collapsible?: boolean }) {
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
  const presetLabel = PRESETS.find((p) => p.id === preset)?.label ?? "Custom";

  const panel = (
    <div className="rounded-xl border border-brand-200 bg-brand-50/40 p-4">
      <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900">
        <SlidersHorizontal className="h-4 w-4 text-brand-700" aria-hidden /> Prompt settings
      </p>
      <Field label="Template" htmlFor={`${idPrefix}-preset`} hint={PRESETS.find((p) => p.id === preset)?.hint ?? "Your own settings"}>
        <Select id={`${idPrefix}-preset`} value={preset} onChange={(e) => applyPreset(e.target.value)}>
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>{p.label}</option>
          ))}
          <option value="custom">Custom</option>
        </Select>
      </Field>
      <Field
        label={`Candidate experience: ${experienceLabel(opts.audience)}`}
        htmlFor={`${idPrefix}-audience`}
        className="mt-3"
        hint="Pick from the list or drag the slider: Fresher (0) up to 10+ years."
      >
        <div className="space-y-2">
          <Select
            id={`${idPrefix}-audience`}
            name="audience"
            value={opts.audience}
            onChange={(e) => setOpt("audience", e.target.value)}
          >
            {EXPERIENCE_LEVELS.map((l) => (
              <option key={l} value={l}>{experienceLabel(l)}</option>
            ))}
          </Select>
          <input
            type="range"
            min={0}
            max={10}
            step={1}
            value={experienceYears(opts.audience)}
            onChange={(e) => setOpt("audience", levelForYears(Number(e.target.value)))}
            className="w-full accent-brand-600"
            aria-label="Years of experience"
          />
          <div className="flex justify-between px-0.5 text-[10px] text-slate-500" aria-hidden>
            {Array.from({ length: 11 }, (_, i) => (
              <span key={i}>{i === 0 ? "0" : i === 10 ? "10+" : i}</span>
            ))}
          </div>
        </div>
      </Field>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {(["cognitive", "style", "explanation"] as const).map((k) => (
          <Field key={k} label={{ cognitive: "Thinking level", style: "Question style", explanation: "Answer explanation" }[k]} htmlFor={`${idPrefix}-${k}`}>
            <Select id={`${idPrefix}-${k}`} name={k} value={opts[k]} onChange={(e) => setOpt(k, e.target.value)}>
              {Object.entries(LABELS[k]).map(([v, l]) => (
                <option key={v} value={v}>{l}</option>
              ))}
            </Select>
          </Field>
        ))}
      </div>
      <Field label={`Temperature: ${opts.temperature.toFixed(1)} — ${tempWord(opts.temperature)}`} htmlFor={`${idPrefix}-temperature`} className="mt-3" hint={`Lower = safer, more similar questions. Higher = more variety. Default from Settings: ${defaultTemperature}`}>
        <div className="flex items-center gap-3">
          <input
            id={`${idPrefix}-temperature`}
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
      <Field label="Avoid (optional)" htmlFor={`${idPrefix}-avoid`} className="mt-3" hint="Topics or question kinds you do NOT want, e.g. dates, trick questions, specific brands">
        <Input id={`${idPrefix}-avoid`} name="avoid" maxLength={1000} placeholder="e.g. history dates, trick questions" />
      </Field>
      <p className="mt-3 rounded-md bg-white px-3 py-2 text-xs leading-relaxed text-slate-600 ring-1 ring-slate-200">
        <b>The AI will be told:</b> write for {experienceYears(opts.audience) === 0 ? "freshers (no experience)" : `candidates with ${experienceLabel(opts.audience)} of experience`}, {LABELS.cognitive[opts.cognitive].toLowerCase()},{" "}
        {LABELS.style[opts.style].toLowerCase()}, {opts.explanation === "DETAILED" ? "detailed" : "short"} explanations. Plus the fixed safety rules: clear and unambiguous,
        no bias, no duplicates, one correct key.
      </p>
    </div>
  );

  if (!collapsible) return panel;
  return (
    <details className="group rounded-xl border border-brand-200 bg-white">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-4 py-3 text-sm [&::-webkit-details-marker]:hidden">
        <SlidersHorizontal className="h-4 w-4 text-brand-700" aria-hidden />
        <span className="font-semibold text-slate-900">Prompt settings</span>
        <span className="text-slate-500">
          · {presetLabel} · temperature {opts.temperature.toFixed(1)}
        </span>
        <span className="ml-auto text-xs font-medium text-brand-700 group-open:hidden">Change</span>
      </summary>
      <div className="border-t border-brand-100 p-3">{panel}</div>
      {/* keep values submitted even when closed */}
    </details>
  );
}
