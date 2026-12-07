import { RotateCw } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { ReviewForm } from "@/components/review-form";
import { reEvaluate, reviewScore } from "@/app/console/review/actions";
import { cn, formatDateTime, titleCase } from "@/lib/utils";
import type { QuestionSnapshot } from "@/lib/types";
import { RichText, stripMarkdown } from "@/components/rich-text";

export interface AnswerRow {
  id: string;
  position: number;
  snapshot: unknown;
  optionOrder: string[];
  answerOptionIds: string[];
  answerText: string | null;
  status: string;
  markedForReview: boolean;
  evalStatus: string;
  autoScore: number | null;
  aiScore: number | null;
  aiCriteria: unknown;
  aiRationale: string | null;
  aiStrengths: string[];
  aiMissing: string[];
  aiConfidence: number | null;
  aiFlags: string[];
  aiModel: string | null;
  aiPromptVersion: string | null;
  aiError: string | null;
  finalScore: number | null;
  reviews: { id: string; aiScore: number | null; previousScore: number | null; newScore: number; reason: string; createdAt: Date; reviewer: { name: string } }[];
}

const LETTERS = "ABCDEFGH";

export function AnswerCard({ row, canReview, defaultOpen }: { row: AnswerRow; canReview: boolean; defaultOpen?: boolean }) {
  const q = row.snapshot as QuestionSnapshot;
  const order = row.optionOrder.length ? row.optionOrder : q.options.map((o) => o.id);
  const byId = new Map(q.options.map((o) => [o.id, o]));
  const criteria = (row.aiCriteria as { criterion: string; score: number; maxMarks: number; comment: string }[] | null) ?? [];
  const needs = row.evalStatus === "NEEDS_REVIEW" || row.evalStatus === "AI_FAILED";
  const scoreTone = row.finalScore == null ? "text-slate-400" : row.finalScore >= q.marks ? "text-emerald-700" : row.finalScore <= 0 ? "text-red-700" : "text-amber-700";

  return (
    <details id={`aq-${row.id}`} open={defaultOpen || needs} className={cn("group rounded-xl border bg-white", needs ? "border-amber-300" : "border-slate-200")}>
      <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-slate-100 text-xs font-semibold text-slate-700">{row.position}</span>
        <span className="min-w-0 flex-1">
          <span className="break-words text-sm text-slate-900">{stripMarkdown(q.stem)}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
            {q.sectionTitle} · {titleCase(q.type)}
            {row.status !== "ANSWERED" && <Badge tone="slate">Unanswered</Badge>}
            {row.markedForReview && <Badge tone="violet">Marked</Badge>}
            {q.type === "SUBJECTIVE" && <StatusBadge status={row.evalStatus} />}
          </span>
        </span>
        <span className={cn("shrink-0 text-sm font-semibold tabular-nums", scoreTone)}>
          {row.finalScore ?? "—"} / {q.marks}
        </span>
      </summary>

      <div className="space-y-4 border-t border-slate-100 px-4 py-4 text-sm">
        <RichText text={q.stem} className="text-slate-900" />

        {q.type !== "SUBJECTIVE" ? (
          <ol className="space-y-1.5">
            {order.map((oid, i) => {
              const o = byId.get(oid);
              if (!o) return null;
              const chosen = row.answerOptionIds.includes(oid);
              const correct = q.correctOptionIds.includes(oid);
              return (
                <li
                  key={oid}
                  className={cn(
                    "flex items-start gap-2 rounded-md border px-3 py-2",
                    correct ? "border-emerald-300 bg-emerald-50" : chosen ? "border-red-300 bg-red-50" : "border-slate-200",
                  )}
                >
                  <b className="w-5 shrink-0">{LETTERS[i]}.</b>
                  <span className="flex-1">{o.text}</span>
                  {chosen && <Badge tone={correct ? "green" : "red"}>Candidate’s answer</Badge>}
                  {correct && <Badge tone="green">Key</Badge>}
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Candidate answer</p>
              <div className="max-h-80 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 text-slate-800">
                {row.answerText?.trim() ? row.answerText : <span className="text-slate-400">No answer</span>}
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Expected answer & rubric</p>
              <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-slate-700">
                {q.expectedAnswer && <p className="whitespace-pre-wrap">{q.expectedAnswer}</p>}
                {q.rubric?.length ? (
                  <ul className="list-disc pl-5">
                    {q.rubric.map((r, i) => <li key={i}>{r.criterion} — <b>{r.maxMarks}</b>{r.description ? `: ${r.description}` : ""}</li>)}
                  </ul>
                ) : null}
              </div>
            </div>
          </div>
        )}

        {q.type === "SUBJECTIVE" && (row.aiScore != null || row.aiError) && (
          <div className="rounded-lg border border-violet-200 bg-violet-50/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-violet-900">AI evaluation (recommendation)</p>
              <span className="text-xs text-violet-800">
                {row.aiModel} · {row.aiPromptVersion}
                {row.aiConfidence != null && <> · confidence {(row.aiConfidence * 100).toFixed(0)}%</>}
              </span>
            </div>
            {row.aiError && <p className="mt-2 text-red-700">AI error: {row.aiError}</p>}
            {row.aiScore != null && (
              <>
                <p className="mt-2 text-slate-800">
                  Proposed score: <b>{row.aiScore}</b> / {q.marks}
                </p>
                {criteria.length > 0 && (
                  <table className="mt-2 w-full text-xs">
                    <tbody className="divide-y divide-violet-100">
                      {criteria.map((c, i) => (
                        <tr key={i}>
                          <td className="py-1 pr-2 font-medium">{c.criterion}</td>
                          <td className="py-1 pr-2 tabular-nums">{c.score}/{c.maxMarks}</td>
                          <td className="py-1 text-slate-600">{c.comment}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {row.aiRationale && <p className="mt-2 text-slate-700">{row.aiRationale}</p>}
                <div className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                  {row.aiStrengths.length > 0 && <p><b>Strengths:</b> {row.aiStrengths.join("; ")}</p>}
                  {row.aiMissing.length > 0 && <p><b>Missing concepts:</b> {row.aiMissing.join("; ")}</p>}
                </div>
              </>
            )}
            {row.aiFlags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {row.aiFlags.map((f) => <Badge key={f} tone="amber">{titleCase(f)}</Badge>)}
              </div>
            )}
          </div>
        )}

        {row.reviews.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Review history</p>
            <ul className="space-y-1 text-xs text-slate-600">
              {row.reviews.map((r) => (
                <li key={r.id}>
                  {formatDateTime(r.createdAt)} — <b>{r.reviewer.name}</b> set {r.previousScore ?? "—"} → <b>{r.newScore}</b> (AI {r.aiScore ?? "—"}): {r.reason}
                </li>
              ))}
            </ul>
          </div>
        )}

        {canReview && q.type === "SUBJECTIVE" && row.evalStatus !== "PENDING" && row.evalStatus !== "PENDING_AI" && (
          <div className="space-y-2">
            <ReviewForm action={reviewScore.bind(null, row.id)} maxMarks={q.marks} aiScore={row.aiScore} currentScore={row.finalScore} />
            {row.answerText?.trim() && (
              <form action={reEvaluate.bind(null, row.id)} className="flex justify-end">
                <SubmitButton variant="ghost" size="sm">
                  <RotateCw className="h-3.5 w-3.5" /> Re-run AI evaluation
                </SubmitButton>
              </form>
            )}
          </div>
        )}
      </div>
    </details>
  );
}
