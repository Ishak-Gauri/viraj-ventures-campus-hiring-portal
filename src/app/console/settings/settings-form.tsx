"use client";

import { useActionState, useState } from "react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import type { AppSettings } from "@/lib/settings";
import { saveSettingsAction } from "./actions";
import { ModelChecker } from "./model-checker";

type Info = {
  keySet: boolean;
  usedToday: number;
  genModel: string;
  evalModel: string;
  envGen: string;
  envEval: string;
  mailReady: boolean;
  mailFrom: string;
  mailHost: string;
};

const MODELS = [
  "gpt-4.1-mini",
  "gpt-4.1",
  "gpt-4.1-nano",
  "gpt-4o-mini",
  "gpt-4o",
  "o4-mini",
  "gpt-5-mini",
  "gpt-5",
];

const cardBody = "w-full min-w-0";
const fieldGrid = "grid w-full min-w-0 grid-cols-1 gap-5 sm:grid-cols-2";
const checkLabel =
  "flex min-w-0 items-start gap-3 rounded-lg border border-slate-200 p-3 sm:p-4";

export function SettingsForm({
  values,
  info,
}: {
  values: AppSettings;
  info: Info;
}) {
  const [state, action] = useActionState(saveSettingsAction, {});
  const [policy, setPolicy] = useState(values.tabSwitchPolicy);
  const [genTemp, setGenTemp] = useState(values.aiGenTemperature);
  const [evalTemp, setEvalTemp] = useState(values.aiEvalTemperature);

  const reasoning = (m: string) => /^(o\d|gpt-5)/i.test(m);

  return (
    <form
      action={action}
      className="w-full min-w-0 max-w-none space-y-5 sm:space-y-6"
    >
      {state.error && <FormAlert>{state.error}</FormAlert>}
      {state.message && <FormAlert tone="success">{state.message}</FormAlert>}

      {/* ORGANISATION */}
      <Card>
        <CardHeader
          title="Organisation & HR contact"
          description="Shown on the home page, footer, help page, drive pages and the campus drive request form for colleges."
        />

        <CardBody className={`${fieldGrid} ${cardBody}`}>
          <Field label="Company name" htmlFor="companyName" required>
            <Input
              id="companyName"
              name="companyName"
              defaultValue={values.companyName}
              required
            />
          </Field>

          <Field label="Contact person / team" htmlFor="supportName">
            <Input
              id="supportName"
              name="supportName"
              defaultValue={values.supportName}
              placeholder="Recruitment Team"
            />
          </Field>

          <Field label="Contact email" htmlFor="supportEmail">
            <Input
              id="supportEmail"
              name="supportEmail"
              type="email"
              defaultValue={values.supportEmail}
              placeholder="hr@company.com"
            />
          </Field>

          <Field
            label="Contact number"
            htmlFor="supportPhone"
            hint="Enter exactly 10 digits. Number must start with 6, 7, 8 or 9."
          >
            <Input
              id="supportPhone"
              name="supportPhone"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              pattern="[6-9][0-9]{9}"
              title="Enter a valid 10-digit mobile number starting with 6, 7, 8 or 9."
              defaultValue={values.supportPhone}
              placeholder="9876543210"
              onChange={(e) => {
                e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10);
              }}
            />
          </Field>

          <Field
            label="Designation"
            htmlFor="supportDesignation"
            hint="Optional, shown under the name"
          >
            <Input
              id="supportDesignation"
              name="supportDesignation"
              defaultValue={values.supportDesignation}
              placeholder="HR Manager — Campus Hiring"
            />
          </Field>

          <Field label="Office hours" htmlFor="supportHours" hint="Optional">
            <Input
              id="supportHours"
              name="supportHours"
              defaultValue={values.supportHours}
              placeholder="Mon–Sat, 10 am – 6 pm IST"
            />
          </Field>

          <label className={`${checkLabel} sm:col-span-2`}>
            <input
              type="checkbox"
              name="campusRequestsEnabled"
              defaultChecked={values.campusRequestsEnabled}
              className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
            />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-slate-900">
                Colleges can request a campus drive
              </span>
              <span className="block text-xs leading-relaxed text-slate-500">
                Shows "Request a campus drive" on the home page. Requests appear
                under Campus requests and are e-mailed to the recruitment team.
              </span>
            </span>
          </label>
        </CardBody>
      </Card>

      {/* TEST SECURITY */}
      <Card>
        <CardHeader
          title="Test security"
          description="What happens when a candidate switches tab, minimises the browser or leaves the test window."
        />

        <CardBody className={`${fieldGrid} ${cardBody}`}>
          <Field label="Tab-switch rule" htmlFor="tabSwitchPolicy">
            <Select
              id="tabSwitchPolicy"
              name="tabSwitchPolicy"
              value={policy}
              onChange={(e) =>
                setPolicy(e.target.value as AppSettings["tabSwitchPolicy"])
              }
            >
              <option value="SUBMIT">Submit test & log out immediately</option>
              <option value="WARN">Warn first, then submit & log out</option>
              <option value="OFF">Off (do not monitor)</option>
            </Select>
          </Field>

          <Field
            label="Warnings allowed"
            htmlFor="tabSwitchWarnings"
            hint={
              policy === "WARN"
                ? "Test is submitted on the next switch after these warnings"
                : 'Only used with "Warn first"'
            }
          >
            <Input
              id="tabSwitchWarnings"
              name="tabSwitchWarnings"
              type="number"
              min={0}
              max={10}
              defaultValue={values.tabSwitchWarnings}
              disabled={policy !== "WARN"}
            />
            {policy !== "WARN" && (
              <input
                type="hidden"
                name="tabSwitchWarnings"
                value={values.tabSwitchWarnings}
              />
            )}
          </Field>

          <label className={`${checkLabel} sm:col-span-2`}>
            <input
              type="checkbox"
              name="tabSwitchStrictFocus"
              defaultChecked={values.tabSwitchStrictFocus}
              className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
            />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-slate-900">
                Strict mode: also count clicking outside the browser
              </span>
              <span className="block text-xs leading-relaxed text-slate-500">
                Off (recommended): only switching tabs, minimising or switching
                apps counts. On: clicking another window for more than 3 seconds
                also counts — this can be triggered by pop-up notifications, the
                browser side panel or extensions, so use it only on controlled
                lab machines. Refreshing the page never counts.
              </span>
            </span>
          </label>
        </CardBody>
      </Card>

      {/* AI SETTINGS */}
      <Card>
        <CardHeader
          title="AI (ChatGPT) — models, temperature & limits"
          description="Controls question generation and the AI marking of subjective answers. Changes apply within 30 seconds; the worker picks them up automatically."
        />

        <CardBody className="w-full min-w-0 space-y-6">
          {/* AI STATUS */}
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                API key
              </p>
              <p
                className={
                  info.keySet
                    ? "mt-1 font-semibold text-emerald-700"
                    : "mt-1 font-semibold text-red-600"
                }
              >
                {info.keySet
                  ? "Configured in .env"
                  : "Missing — set OPENAI_API_KEY"}
              </p>
            </div>

            <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                AI questions today
              </p>
              <p className="mt-1 font-semibold tabular-nums text-slate-900">
                {info.usedToday} /{" "}
                {values.aiDailyQuestionLimit > 0
                  ? values.aiDailyQuestionLimit
                  : "∞"}
              </p>
            </div>

            <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Models in use
              </p>
              <p className="mt-1 wrap-break-word text-sm text-slate-900">
                Gen: <b>{info.genModel}</b> · Eval: <b>{info.evalModel}</b>
              </p>
            </div>
          </div>

          {/* AI ENABLE / DISABLE */}
          <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
            <label className={checkLabel}>
              <input
                type="checkbox"
                name="aiGenerationEnabled"
                defaultChecked={values.aiGenerationEnabled}
                className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
              />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-900">
                  AI question generation
                </span>
                <span className="block text-xs leading-relaxed text-slate-500">
                  "Generate with AI" in role banks (topic or PDF/Word) and "AI
                  fill" in test sections.
                </span>
              </span>
            </label>

            <label className={checkLabel}>
              <input
                type="checkbox"
                name="aiEvaluationEnabled"
                defaultChecked={values.aiEvaluationEnabled}
                className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
              />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-slate-900">
                  AI marking of subjective answers
                </span>
                <span className="block text-xs leading-relaxed text-slate-500">
                  When off, only keyword marking is used (no AI). Uncertain
                  marks go to the review queue.
                </span>
              </span>
            </label>
          </div>

          <Field
            label="How written answers are marked"
            htmlFor="aiEvalMode"
            hint="Keyword match = 0 AI cost: marks come from how many key terms of the model answer and rubric the candidate covered (not exact wording). Hybrid = keywords for clear cases (very good / blank / off-topic), AI only for the rest. Every mark can be changed in the Review queue."
          >
            <Select
              id="aiEvalMode"
              name="aiEvalMode"
              defaultValue={values.aiEvalMode}
            >
              <option value="KEYWORD">
                Keyword match only — no AI, no cost
              </option>
              <option value="HYBRID">
                Hybrid — keywords first, AI only when unsure (recommended)
              </option>
              <option value="AI">
                AI for every written answer (highest cost)
              </option>
            </Select>
          </Field>

          <datalist id="ai-models">
            {MODELS.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>

          <ModelChecker />

          {/* MODELS AND TEMPERATURE */}
          <div className="grid min-w-0 grid-cols-1 gap-5 md:grid-cols-2">
            <Field
              label="Generation model"
              htmlFor="aiGenerationModel"
              hint={`Any model name works. Leave blank to use .env (${info.envGen}).`}
            >
              <Input
                id="aiGenerationModel"
                name="aiGenerationModel"
                list="ai-models"
                defaultValue={values.aiGenerationModel}
                placeholder={info.envGen}
              />
            </Field>

            <Field
              label="Evaluation model"
              htmlFor="aiEvaluationModel"
              hint={`Any model name works. Leave blank to use .env (${info.envEval}).`}
            >
              <Input
                id="aiEvaluationModel"
                name="aiEvaluationModel"
                list="ai-models"
                defaultValue={values.aiEvaluationModel}
                placeholder={info.envEval}
              />
            </Field>

            <Field
              label={`Generation temperature: ${genTemp.toFixed(1)}`}
              htmlFor="aiGenTemperature"
              hint="0 = predictable · 0.7 = recommended · 1.2+ = very varied (may reduce accuracy)"
            >
              <div className="flex min-w-0 items-center gap-3">
                <input
                  id="aiGenTemperature"
                  type="range"
                  min={0}
                  max={2}
                  step={0.1}
                  value={genTemp}
                  onChange={(e) => setGenTemp(Number(e.target.value))}
                  className="min-w-0 flex-1 accent-brand-600"
                />
                <Input
                  name="aiGenTemperature"
                  type="number"
                  min={0}
                  max={2}
                  step={0.1}
                  value={genTemp}
                  onChange={(e) => setGenTemp(Number(e.target.value))}
                  className="w-20 shrink-0"
                  aria-label="Generation temperature"
                />
              </div>
              {reasoning(info.genModel) && (
                <p className="mt-1 text-xs text-amber-700">
                  {info.genModel} does not support temperature — it will be
                  ignored.
                </p>
              )}
            </Field>

            <Field
              label={`Evaluation temperature: ${evalTemp.toFixed(1)}`}
              htmlFor="aiEvalTemperature"
              hint="Keep at 0 so the same answer always gets the same marks"
            >
              <div className="flex min-w-0 items-center gap-3">
                <input
                  id="aiEvalTemperature"
                  type="range"
                  min={0}
                  max={1}
                  step={0.1}
                  value={evalTemp}
                  onChange={(e) => setEvalTemp(Number(e.target.value))}
                  className="min-w-0 flex-1 accent-brand-600"
                />
                <Input
                  name="aiEvalTemperature"
                  type="number"
                  min={0}
                  max={1}
                  step={0.1}
                  value={evalTemp}
                  onChange={(e) => setEvalTemp(Number(e.target.value))}
                  className="w-20 shrink-0"
                  aria-label="Evaluation temperature"
                />
              </div>
              {reasoning(info.evalModel) && (
                <p className="mt-1 text-xs text-amber-700">
                  {info.evalModel} does not support temperature — it will be
                  ignored.
                </p>
              )}
            </Field>
          </div>

          {/* LIMITS */}
          <div className="min-w-0">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Limits
            </p>

            <div className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              <Field
                label="Questions per difficulty"
                htmlFor="aiMaxPerDifficulty"
                hint="Max Easy / Medium / Hard in one request (1–100)"
              >
                <Input
                  id="aiMaxPerDifficulty"
                  name="aiMaxPerDifficulty"
                  type="number"
                  min={1}
                  max={100}
                  defaultValue={values.aiMaxPerDifficulty}
                />
              </Field>

              <Field
                label="Questions per request"
                htmlFor="aiMaxPerRequest"
                hint="Total in one click (1–200)"
              >
                <Input
                  id="aiMaxPerRequest"
                  name="aiMaxPerRequest"
                  type="number"
                  min={1}
                  max={200}
                  defaultValue={values.aiMaxPerRequest}
                />
              </Field>

              <Field
                label="Daily AI question limit"
                htmlFor="aiDailyQuestionLimit"
                hint="Controls OpenAI cost · 0 = unlimited · resets at midnight IST"
              >
                <Input
                  id="aiDailyQuestionLimit"
                  name="aiDailyQuestionLimit"
                  type="number"
                  min={0}
                  max={100000}
                  defaultValue={values.aiDailyQuestionLimit}
                />
              </Field>

              <Field
                label="Daily AI budget (USD)"
                htmlFor="aiDailyBudgetUsd"
                hint="Hard stop for OpenAI spend per day · 0 = no limit · resets at midnight IST"
              >
                <Input
                  id="aiDailyBudgetUsd"
                  name="aiDailyBudgetUsd"
                  type="number"
                  min={0}
                  max={10000}
                  step={0.5}
                  defaultValue={values.aiDailyBudgetUsd}
                />
              </Field>

              <Field
                label="Monthly AI budget (USD)"
                htmlFor="aiMonthlyBudgetUsd"
                hint="Hard stop per calendar month · 0 = no limit · see Console → AI usage"
              >
                <Input
                  id="aiMonthlyBudgetUsd"
                  name="aiMonthlyBudgetUsd"
                  type="number"
                  min={0}
                  max={100000}
                  step={1}
                  defaultValue={values.aiMonthlyBudgetUsd}
                />
              </Field>

              <Field
                label="Max output tokens per AI call"
                htmlFor="aiMaxOutputTokens"
                hint="1,000–32,000 · raise if you see 'cut off by the token limit'"
              >
                <Input
                  id="aiMaxOutputTokens"
                  name="aiMaxOutputTokens"
                  type="number"
                  min={1000}
                  max={32000}
                  step={500}
                  defaultValue={values.aiMaxOutputTokens}
                />
              </Field>

              <Field
                label="Max upload size (MB)"
                htmlFor="aiMaxUploadMB"
                hint="PDF / Word files for question generation (1–50)"
              >
                <Input
                  id="aiMaxUploadMB"
                  name="aiMaxUploadMB"
                  type="number"
                  min={1}
                  max={50}
                  defaultValue={values.aiMaxUploadMB}
                />
              </Field>

              <Field
                label="Text sent per AI call from a document"
                htmlFor="aiDocContextChars"
                hint="Only the parts of the file that match the topic are sent (RAG) · 12,000 ≈ 3k tokens"
              >
                <Input
                  id="aiDocContextChars"
                  name="aiDocContextChars"
                  type="number"
                  min={2000}
                  max={60000}
                  step={1000}
                  defaultValue={values.aiDocContextChars}
                />
              </Field>

              <Field
                label="Document text read from an upload (characters)"
                htmlFor="aiMaxSourceChars"
                hint="The file is indexed up to this length · longer files are trimmed"
              >
                <Input
                  id="aiMaxSourceChars"
                  name="aiMaxSourceChars"
                  type="number"
                  min={5000}
                  max={200000}
                  step={1000}
                  defaultValue={values.aiMaxSourceChars}
                />
              </Field>
            </div>
          </div>

          {/* HUMAN REVIEW */}
          <div className="min-w-0">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Human review of AI marks
            </p>

            <div className={fieldGrid}>
              <Field
                label="Send to review below confidence"
                htmlFor="aiReviewConfidence"
                hint="0–1 · AI marks with lower confidence go to the Review queue (0.7 recommended)"
              >
                <Input
                  id="aiReviewConfidence"
                  name="aiReviewConfidence"
                  type="number"
                  min={0}
                  max={1}
                  step={0.05}
                  defaultValue={values.aiReviewConfidence}
                />
              </Field>

              <Field
                label="Random QA sample (%)"
                htmlFor="aiReviewSamplePercent"
                hint="Share of confident AI marks also sent for a human spot-check"
              >
                <Input
                  id="aiReviewSamplePercent"
                  name="aiReviewSamplePercent"
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  defaultValue={values.aiReviewSamplePercent}
                />
              </Field>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* EMAIL NOTIFICATIONS */}
      <Card>
        <CardHeader
          title="E-mail notifications (Amazon SES)"
          description="Candidates get a confirmation after registering and after submitting. The recruitment team gets every result with section-wise marks."
        />

        <CardBody className="w-full min-w-0 space-y-5">
          <div
            className={
              info.mailReady
                ? "min-w-0 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
                : "min-w-0 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
            }
          >
            {info.mailReady ? (
              <>
                <b>Connected.</b> Sending from{" "}
                <span className="wrap-break-word font-mono">
                  {info.mailFrom}
                </span>{" "}
                via {info.mailHost}.
              </>
            ) : (
              <>
                <b>Not set up yet — no e-mails are sent.</b> Add{" "}
                <code>SMTP_HOST</code>, <code>SMTP_PORT</code>,{" "}
                <code>SMTP_USER</code>, <code>SMTP_PASS</code> and{" "}
                <code>MAIL_FROM</code> (your Amazon SES SMTP details) to the
                server <code>.env</code> and restart the app.
              </>
            )}
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-3">
            {(
              [
                [
                  "emailCandidateRegistration",
                  "Candidate: registration confirmed",
                  "Candidate ID, drive, role, test time and rules",
                ],
                [
                  "emailCandidateSubmission",
                  "Candidate: test submitted",
                  "Submit time, time taken, questions answered (no marks)",
                ],
                [
                  "emailTeamResults",
                  "Team: every candidate's result",
                  "Score, rank, section-wise marks, tab switches, link",
                ],
              ] as const
            ).map(([name, title, hint]) => (
              <label key={name} className={checkLabel}>
                <input
                  type="checkbox"
                  name={name}
                  defaultChecked={values[name]}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-brand-600"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900">
                    {title}
                  </span>
                  <span className="block text-xs leading-relaxed text-slate-500">
                    {hint}
                  </span>
                </span>
              </label>
            ))}
          </div>

          <Field
            label="Recruitment team e-mails"
            htmlFor="teamEmails"
            hint="Comma separated, up to 20. They receive each result and the drive reports (Drive reports → E-mail report)."
          >
            <Input
              id="teamEmails"
              name="teamEmails"
              defaultValue={values.teamEmails}
              placeholder="hr@viraajventures.com, lead@viraajventures.com"
            />
          </Field>
        </CardBody>
      </Card>

      {/* SAVE */}
      <div className="flex w-full justify-end">
        <SubmitButton pendingText="Saving…">Save settings</SubmitButton>
      </div>
    </form>
  );
}
