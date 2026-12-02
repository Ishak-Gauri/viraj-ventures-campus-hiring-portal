"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { Button, LinkButton } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import type { ActionState } from "@/lib/action-state";
import { RichTextarea } from "@/components/rich-textarea";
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

export function QuestionForm({
  action,
  values,
  readOnly,
  roles,
  defaultRoleId,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  values?: QuestionFormValues;
  readOnly?: boolean;
  roles: { id: string; name: string }[];
  defaultRoleId?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const [v, setV] = useState<QuestionFormValues>(values ?? { ...blank, jobRoleId: defaultRoleId ?? "" });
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
      {state.error && <FormAlert>{state.error}</FormAlert>}
      {state.message && <FormAlert tone="success">{state.message}</FormAlert>}

      <fieldset disabled={readOnly} className="space-y-6">
        <Card>
          <CardHeader title="Question" />
          <CardBody className="grid gap-5 md:grid-cols-4">
            <Field label="Job role (question bank)" htmlFor="jobRoleId" required error={f.jobRoleId} className="md:col-span-4" hint="This question can only be used in assessments for this role.">
              <Select id="jobRoleId" value={v.jobRoleId} onChange={(e) => set("jobRoleId", e.target.value)} aria-invalid={!!f.jobRoleId}>
                <option value="" disabled>Select job role…</option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </Select>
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
            <Field label="Language" htmlFor="language">
              <Input id="language" value={v.language} onChange={(e) => set("language", e.target.value)} maxLength={10} />
            </Field>
            <Field label="Question text" htmlFor="stem" required error={f.stem} className="md:col-span-4">
              <RichTextarea id="stem" rows={6} value={v.stem} onChange={(t) => set("stem", t)} invalid={!!f.stem} placeholder="Type the question… use the toolbar for code, bold or lists" />
            </Field>
            <Field label="Subject / section" htmlFor="subject" hint="e.g. Aptitude, Technical">
              <Input id="subject" value={v.subject} onChange={(e) => set("subject", e.target.value)} />
            </Field>
            <Field label="Topic" htmlFor="topic" required error={f.topic}>
              <Input id="topic" value={v.topic} onChange={(e) => set("topic", e.target.value)} />
            </Field>
            <Field label="Marks" htmlFor="marks" required error={f.marks}>
              <Input id="marks" type="number" min={0.25} step={0.25} value={v.marks} onChange={(e) => set("marks", Number(e.target.value))} />
            </Field>
            {isChoice ? (
              <Field label="Negative marks" htmlFor="neg" hint="Deducted if wrong (when enabled)" error={f.negativeMarks}>
                <Input id="neg" type="number" min={0} step={0.25} value={v.negativeMarks} onChange={(e) => set("negativeMarks", Number(e.target.value))} />
              </Field>
            ) : (
              <div />
            )}
            <Field label="Tags" htmlFor="tags" hint="Comma separated" className="md:col-span-4">
              <Input id="tags" value={v.tags.join(", ")} onChange={(e) => set("tags", e.target.value.split(",").map((t) => t.trim()).filter(Boolean))} />
            </Field>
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
        <div className="flex justify-end gap-2">
          <LinkButton href="/console/questions" variant="outline">
            Back
          </LinkButton>
          <SubmitButton pendingText="Saving…">Save question</SubmitButton>
        </div>
      )}
    </form>
  );
}
