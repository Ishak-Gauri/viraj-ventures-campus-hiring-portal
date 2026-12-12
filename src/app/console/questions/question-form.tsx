"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { Button, LinkButton } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";
import { RichTextarea } from "@/components/rich-textarea";
import { RoleCombobox } from "@/components/role-combobox";
import { SectionPicker } from "./section-picker";
import type { QuestionOption, QuestionTypeT, RubricCriterion } from "@/lib/types";

export interface QuestionFormValues {
  jobRoleId: string;
  type: QuestionTypeT;
  stem: string;
  options: QuestionOption[];
  correctOptionIds: string[];
  explanation: string;
  expectedAnswer: string;
  rubric: RubricCriterion[];
  marks: number;
  negativeMarks: number;
  minWords: number | null;
  maxWords: number | null;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  topic: string;
  subject: string;
  tags: string[];
  language: string;
}

const IDS = "abcdefgh";
const TF: QuestionOption[] = [
  { id: "t", text: "True" },
  { id: "f", text: "False" },
];

const blank: QuestionFormValues = {
  jobRoleId: "",
  type: "SINGLE_CHOICE",
  stem: "",
  options: [
    { id: "a", text: "" },
    { id: "b", text: "" },
    { id: "c", text: "" },
    { id: "d", text: "" },
  ],
  correctOptionIds: [],
  explanation: "",
  expectedAnswer: "",
  rubric: [{ criterion: "", maxMarks: 1, description: "" }],
  marks: 1,
  negativeMarks: 0,
  minWords: null,
  maxWords: null,
  difficulty: "MEDIUM",
  topic: "",
  subject: "",
  tags: [],
  language: "en",
};

/** Writing a question straight into a test paper's section (from the test paper page). */
export interface SectionTarget {
  sectionId: string;
  sectionTitle: string;
  assessmentId: string;
  assessmentTitle: string;
}

export function QuestionForm({
  action,
  values,
  readOnly,
  defaultRole,
  target,
  canApprove = false,
  savedNote,
  initialSubject,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  values?: QuestionFormValues;
  readOnly?: boolean;
  /** The question's job role (id + name) */
  defaultRole?: { id: string; name: string } | null;
  target?: SectionTarget | null;
  /** New questions: show "Approve now" */
  canApprove?: boolean;
  /** Shown after "Save & write another" */
  savedNote?: string | null;
  /** New questions: start in this section (after "Save & write another") */
  initialSubject?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const [role, setRole] = useState<{ id: string; name: string } | null>(defaultRole ?? null);
  const [v, setV] = useState<QuestionFormValues>(
    values ?? { ...blank, jobRoleId: defaultRole?.id ?? "", subject: target?.sectionTitle ?? initialSubject ?? "" },
  );
  const isNew = !values;
  const set = <K extends keyof QuestionFormValues>(k: K, val: QuestionFormValues[K]) => setV((p) => ({ ...p, [k]: val }));
  const f = state.fields ?? {};
  const isChoice = v.type !== "SUBJECTIVE";

  const changeType = (t: QuestionTypeT) => {
    setV((p) => {
      if (t === "TRUE_FALSE") return { ...p, type: t, options: TF, correctOptionIds: p.correctOptionIds.filter((c) => c === "t" || c === "f").slice(0, 1) };
      if (t === "SUBJECTIVE") return { ...p, type: t, correctOptionIds: [] };
      const options = p.type === "TRUE_FALSE" || p.options.length < 2 ? blank.options : p.options;
      return { ...p, type: t, options, correctOptionIds: t === "SINGLE_CHOICE" ? p.correctOptionIds.slice(0, 1) : p.correctOptionIds };
    });
  };

  const toggleCorrect = (id: string) => {
    if (v.type === "MULTIPLE_CHOICE") set("correctOptionIds", v.correctOptionIds.includes(id) ? v.correctOptionIds.filter((c) => c !== id) : [...v.correctOptionIds, id]);
    else set("correctOptionIds", [id]);
  };

  const payload = JSON.stringify({
    ...v,
    options: isChoice ? v.options : [],
    correctOptionIds: isChoice ? v.correctOptionIds : [],
    rubric: v.type === "SUBJECTIVE" ? v.rubric.filter((r) => r.criterion.trim()) : null,
    expectedAnswer: v.type === "SUBJECTIVE" ? v.expectedAnswer : null,
    minWords: v.type === "SUBJECTIVE" ? v.minWords : null,
    maxWords: v.type === "SUBJECTIVE" ? v.maxWords : null,
  });
  const rubricSum = v.rubric.reduce((a, r) => a + (Number(r.maxMarks) || 0), 0);

  return (
    <form action={formAction} className="space-y-6">
      <input type="hidden" name="payload" value={payload} />
      {target && <input type="hidden" name="addToSection" value={target.sectionId} />}
      {target && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#e6d9bf] bg-[#fbf6ea] px-4 py-3 text-sm">
          <span className="text-slate-700">
            Writing into section <b className="font-semibold text-slate-900">{target.sectionTitle}</b> of <b className="font-semibold text-slate-900">{target.assessmentTitle}</b>.
            {canApprove ? " Approve it to make it count right away." : " It joins the section once it is approved."}
          </span>
          <LinkButton href={`/console/assessments/${target.assessmentId}#section-${target.sectionId}`} size="sm" variant="outline">
            Back to test paper
          </LinkButton>
        </div>
      )}
      {savedNote && <FormAlert tone="success">{savedNote}</FormAlert>}
      {state.error && <FormAlert>{state.error}</FormAlert>}
      {state.message && <FormAlert tone="success">{state.message}</FormAlert>}

      <fieldset disabled={readOnly} className="space-y-6">
        <Card>
          <CardHeader title="Question" />
          <CardBody className="grid gap-5 md:grid-cols-4">
            <Field label="Job role (question bank)" htmlFor="jobRoleId" required error={f.jobRoleId} className="md:col-span-2" hint={target ? "Same as the test paper." : "The question can only be used in test papers for this role."}>
              <RoleCombobox
                id="jobRoleId"
                name="jobRolePick"
                value={role}
                invalid={!!f.jobRoleId}
                includeInactive={!isNew}
                placeholder="Search job role, e.g. QA Engineer"
                onPick={(r) => {
                  setRole({ id: r.id, name: r.name });
                  set("jobRoleId", r.id);
                }}
                onClear={target || readOnly ? undefined : () => { setRole(null); set("jobRoleId", ""); }}
              />
            </Field>
            <Field label="Section" htmlFor="subject" required={!!target} error={f.subject} className="md:col-span-2" hint={target ? `Goes into “${target.sectionTitle}” of ${target.assessmentTitle}.` : "e.g. Aptitude, Technical. Empty = General."}>
              <SectionPicker roleId={v.jobRoleId} value={v.subject} onChange={(t) => set("subject", t)} locked={!!target} invalid={!!f.subject} />
            </Field>
            <Field label="Type" htmlFor="type" required className="md:col-span-2">
              <Select id="type" value={v.type} onChange={(e) => changeType(e.target.value as QuestionTypeT)}>
                <option value="SINGLE_CHOICE">Single choice</option>
                <option value="MULTIPLE_CHOICE">Multiple choice (multiple correct)</option>
                <option value="TRUE_FALSE">True / False</option>
                <option value="SUBJECTIVE">Subjective (written)</option>
              </Select>
            </Field>
            <Field label="Difficulty" htmlFor="difficulty" required>
              <Select id="difficulty" value={v.difficulty} onChange={(e) => set("difficulty", e.target.value as QuestionFormValues["difficulty"])}>
                <option value="EASY">Easy</option>
                <option value="MEDIUM">Medium</option>
                <option value="HARD">Hard</option>
              </Select>
            </Field>
            <Field label="Marks" htmlFor="marks" required error={f.marks} hint="Score for a correct answer">
              <Input id="marks" type="number" min={0.25} step={0.25} value={v.marks} onChange={(e) => set("marks", Number(e.target.value))} />
            </Field>
            <Field label="Question text" htmlFor="stem" required error={f.stem} className="md:col-span-4">
              <RichTextarea id="stem" rows={6} value={v.stem} onChange={(t) => set("stem", t)} invalid={!!f.stem} placeholder="Type the question… use the toolbar for code, bold or lists" />
            </Field>
            <details className="group rounded-lg border border-slate-200 md:col-span-4" open={!!(f.topic || f.negativeMarks || (v.negativeMarks ?? 0) > 0)}>
              <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-medium text-slate-700 [&::-webkit-details-marker]:hidden">
                <span>
                  More options <span className="font-normal text-slate-500">· topic{isChoice ? ", negative marks" : ""} (optional)</span>
                </span>
                <span className="text-slate-400 transition group-open:rotate-180" aria-hidden>⌄</span>
              </summary>
              <div className="grid gap-4 border-t border-slate-200 p-4 sm:grid-cols-2">
                <Field label="Topic" htmlFor="topic" error={f.topic} hint={`Narrower than the section, e.g. “React hooks”. Empty = ${v.subject.trim() || "the section name"}.`}>
                  <Input id="topic" value={v.topic} maxLength={120} onChange={(e) => set("topic", e.target.value)} />
                </Field>
                {isChoice && (
                  <Field label="Negative marks" htmlFor="neg" error={f.negativeMarks} hint="Cut for a wrong answer, only if the test paper has negative marking on.">
                    <Input id="neg" type="number" min={0} step={0.25} value={v.negativeMarks} onChange={(e) => set("negativeMarks", Number(e.target.value))} />
                  </Field>
                )}
              </div>
            </details>
          </CardBody>
        </Card>

        {isChoice ? (
          <Card>
            <CardHeader
              title="Options & answer key"
              description={v.type === "MULTIPLE_CHOICE" ? "Tick every correct option." : "Select the single correct option."}
            />
            <CardBody className="space-y-3">
              {f.options && <p className="text-sm text-red-600">{f.options}</p>}
              {f.correctOptionIds && <p className="text-sm text-red-600">{f.correctOptionIds}</p>}
              {v.options.map((o, i) => (
                <div key={o.id} className="flex items-center gap-3">
                  <input
                    type={v.type === "MULTIPLE_CHOICE" ? "checkbox" : "radio"}
                    name="correct"
                    aria-label={`Mark option ${o.id.toUpperCase()} correct`}
                    checked={v.correctOptionIds.includes(o.id)}
                    onChange={() => toggleCorrect(o.id)}
                    className="h-4 w-4 accent-emerald-600"
                  />
                  <span className="w-6 text-sm font-semibold text-slate-500">{o.id.toUpperCase()}</span>
                  <Input
                    value={o.text}
                    readOnly={v.type === "TRUE_FALSE"}
                    onChange={(e) => set("options", v.options.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))}
                    placeholder={`Option ${o.id.toUpperCase()}`}
                  />
                  {v.type !== "TRUE_FALSE" && v.options.length > 2 && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Remove option"
                      onClick={() => {
                        const options = v.options.filter((_, j) => j !== i).map((x, j) => ({ ...x, id: IDS[j] }));
                        setV((p) => ({ ...p, options, correctOptionIds: [] }));
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
              {v.type !== "TRUE_FALSE" && v.options.length < 8 && (
                <Button variant="outline" size="sm" onClick={() => set("options", [...v.options, { id: IDS[v.options.length], text: "" }])}>
                  <Plus className="h-4 w-4" /> Add option
                </Button>
              )}
              <Field label="Explanation" htmlFor="explanation" hint="Shown to reviewers, never to candidates">
                <Textarea id="explanation" rows={2} value={v.explanation} onChange={(e) => set("explanation", e.target.value)} />
              </Field>
            </CardBody>
          </Card>
        ) : (
          <Card>
            <CardHeader title="Evaluation guidance" description="Used for AI-assisted scoring and by human reviewers. Never shown to candidates." />
            <CardBody className="space-y-5">
              <Field label="Expected answer / model answer" htmlFor="expected" error={f.expectedAnswer}>
                <RichTextarea id="expected" rows={5} value={v.expectedAnswer} onChange={(t) => set("expectedAnswer", t)} />
              </Field>
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-medium text-slate-700">Rubric</p>
                  <span className={rubricSum === v.marks ? "text-xs text-emerald-700" : "text-xs text-red-600"}>
                    {rubricSum} / {v.marks} marks allocated
                  </span>
                </div>
                {f.rubric && <p className="mb-2 text-sm text-red-600">{f.rubric}</p>}
                <div className="space-y-2">
                  {v.rubric.map((r, i) => (
                    <div key={i} className="grid gap-2 sm:grid-cols-[1fr_100px_1.5fr_auto]">
                      <Input aria-label="Criterion" placeholder="Criterion" value={r.criterion} onChange={(e) => set("rubric", v.rubric.map((x, j) => (j === i ? { ...x, criterion: e.target.value } : x)))} />
                      <Input aria-label="Max marks" type="number" min={0.25} step={0.25} value={r.maxMarks} onChange={(e) => set("rubric", v.rubric.map((x, j) => (j === i ? { ...x, maxMarks: Number(e.target.value) } : x)))} />
                      <Input aria-label="Description" placeholder="What earns these marks" value={r.description ?? ""} onChange={(e) => set("rubric", v.rubric.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                      <Button variant="ghost" size="icon" aria-label="Remove criterion" onClick={() => set("rubric", v.rubric.filter((_, j) => j !== i))}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  ))}
                </div>
                <Button variant="outline" size="sm" className="mt-2" onClick={() => set("rubric", [...v.rubric, { criterion: "", maxMarks: 1, description: "" }])}>
                  <Plus className="h-4 w-4" /> Add criterion
                </Button>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Minimum words" htmlFor="minw" error={f.minWords}>
                  <Input id="minw" type="number" min={0} value={v.minWords ?? ""} onChange={(e) => set("minWords", e.target.value ? Number(e.target.value) : null)} />
                </Field>
                <Field label="Maximum words" htmlFor="maxw">
                  <Input id="maxw" type="number" min={1} value={v.maxWords ?? ""} onChange={(e) => set("maxWords", e.target.value ? Number(e.target.value) : null)} />
                </Field>
              </div>
            </CardBody>
          </Card>
        )}
      </fieldset>

      {!readOnly && (
        <div className="sticky bottom-0 z-10 -mx-1 flex flex-col gap-3 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,0.04)] backdrop-blur sm:flex-row sm:items-center sm:justify-between">
          {isNew && canApprove ? (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" name="approve" defaultChecked={!!target} className="h-4 w-4 accent-brand-600" />
              Approve now <span className="text-slate-500">(ready for tests; otherwise it stays a draft)</span>
            </label>
          ) : (
            <span className="text-xs text-slate-500">{isNew ? "New questions start as drafts." : "Fields marked * are required."}</span>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <LinkButton href={target ? `/console/assessments/${target.assessmentId}#section-${target.sectionId}` : role ? `/console/banks/${role.id}` : "/console/questions"} variant="outline">
              Cancel
            </LinkButton>
            {isNew && (
              <SubmitButton name="next" value="another" variant="outline" pendingText="Saving…">
                Save &amp; write another
              </SubmitButton>
            )}
            <SubmitButton name="next" value="done" pendingText="Saving…">
              Save question
            </SubmitButton>
          </div>
        </div>
      )}
    </form>
  );
}
