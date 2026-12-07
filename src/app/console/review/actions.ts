"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { clampSubjective } from "@/lib/scoring";
import { aggregateAttempt, requestReEvaluation } from "@/lib/evaluation-service";
import type { ActionState } from "@/lib/action-state";
import type { QuestionSnapshot } from "@/lib/types";

const schema = z.object({
  score: z.coerce.number().min(0),
  reason: z.string().trim().min(3, "Give a short reason for the score").max(1000),
});

/** Human review: accept or adjust the AI-proposed score. Original AI score is preserved (SRD §5.8). */
export async function reviewScore(attemptQuestionId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff("scores.review");
  const parsed = schema.safeParse({ score: fd.get("score"), reason: fd.get("reason") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };

  const aq = await prisma.attemptQuestion.findUnique({
    where: { id: attemptQuestionId },
    select: { id: true, attemptId: true, snapshot: true, aiScore: true, finalScore: true, evalStatus: true, attempt: { select: { state: true } } },
  });
  if (!aq) return { error: "Answer not found." };
  if (aq.attempt.state === "REGISTERED" || aq.attempt.state === "IN_PROGRESS") return { error: "The attempt has not been submitted yet." };
  const snap = aq.snapshot as unknown as QuestionSnapshot;
  if (snap.type !== "SUBJECTIVE") return { error: "Objective answers are scored by the answer key and cannot be overridden here." };
  if (parsed.data.score > snap.marks) return { error: `Score cannot exceed ${snap.marks}.` };

  const newScore = clampSubjective(parsed.data.score, snap.marks);
  await prisma.$transaction([
    prisma.scoreReview.create({
      data: {
        attemptQuestionId: aq.id,
        reviewerId: user.id,
        aiScore: aq.aiScore,
        previousScore: aq.finalScore,
        newScore,
        reason: parsed.data.reason,
      },
    }),
    prisma.attemptQuestion.update({ where: { id: aq.id }, data: { finalScore: newScore, evalStatus: "REVIEWED" } }),
  ]);
  await audit({ type: "STAFF", id: user.id }, "score.reviewed", { type: "AttemptQuestion", id: aq.id }, {
    attemptId: aq.attemptId,
    aiScore: aq.aiScore,
    previous: aq.finalScore,
    newScore,
    reason: parsed.data.reason,
  });
  await aggregateAttempt(aq.attemptId);
  revalidatePath("/console/review");
  revalidatePath(`/console/candidates`);
  return { ok: true, message: `Score set to ${newScore}.` };
}

export async function reEvaluate(attemptQuestionId: string) {
  const user = await requireStaff("scores.review");
  await requestReEvaluation(attemptQuestionId);
  await audit({ type: "STAFF", id: user.id }, "score.reevaluation_requested", { type: "AttemptQuestion", id: attemptQuestionId });
  revalidatePath("/console/review");
}

/**
 * Delete = remove the answer from the review queue (all tabs). The candidate's answer is kept.
 * If it was still waiting for review, its current score is accepted (AI score, or 0 when there
 * is none) and a review note is saved, so the candidate's result can be completed.
 */
export async function removeFromQueue(attemptQuestionId: string) {
  const user = await requireStaff("scores.review");
  const aq = await prisma.attemptQuestion.findUnique({
    where: { id: attemptQuestionId },
    select: { id: true, attemptId: true, snapshot: true, aiScore: true, finalScore: true, evalStatus: true, attempt: { select: { state: true } } },
  });
  if (!aq) return;
  if (aq.attempt.state === "REGISTERED" || aq.attempt.state === "IN_PROGRESS") return;
  const snap = aq.snapshot as unknown as QuestionSnapshot;
  const waiting = aq.evalStatus === "NEEDS_REVIEW" || aq.evalStatus === "AI_FAILED" || aq.evalStatus === "AI_SCORED";
  const score = clampSubjective(aq.finalScore ?? aq.aiScore ?? 0, snap.marks);
  const now = new Date();

  await prisma.$transaction([
    ...(waiting
      ? [
          prisma.scoreReview.create({
            data: {
              attemptQuestionId: aq.id,
              reviewerId: user.id,
              aiScore: aq.aiScore,
              previousScore: aq.finalScore,
              newScore: score,
              reason: "Removed from the review queue (score accepted as shown).",
            },
          }),
        ]
      : []),
    prisma.attemptQuestion.update({
      where: { id: aq.id },
      data: waiting ? { reviewHiddenAt: now, finalScore: score, evalStatus: "REVIEWED" } : { reviewHiddenAt: now },
    }),
  ]);
  await audit({ type: "STAFF", id: user.id }, "score.removed_from_queue", { type: "AttemptQuestion", id: aq.id }, {
    attemptId: aq.attemptId,
    previousStatus: aq.evalStatus,
    score: waiting ? score : aq.finalScore,
  });
  if (waiting) await aggregateAttempt(aq.attemptId);
  revalidatePath("/console/review");
  revalidatePath("/console/candidates");
}
