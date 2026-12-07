// Scoring pipeline run by the worker (SRD §5.6–5.9). Idempotent: safe to re-run.
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { env } from "./env";
import { enqueue } from "./jobs";
import { aggregate, scoreObjective } from "./scoring";
import { aiConfigured, friendlyAiError, isPermanentAiError } from "./ai/openai";
import { getSettings } from "./settings";
import { evaluateSubjective } from "./ai/evaluate-answer";
import { AiLimitError } from "./ai/usage";
import { audit } from "./audit";
import type { QuestionSnapshot } from "./types";
import { queueResultMail, queueSubmissionMail } from "./mail/notify";

/** Step 1: deterministic objective scoring + queue subjective answers for AI. */
export async function scoreAttempt(attemptId: string) {
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: {
      assessment: { select: { negativeMarking: true } },
      questions: { select: { id: true, snapshot: true, answerOptionIds: true, answerText: true, evalStatus: true } },
    },
  });
  if (!attempt || attempt.state === "REGISTERED" || attempt.state === "IN_PROGRESS") return;
  // Every submission (by the candidate, the timer or a tab switch) passes through here once.
  await queueSubmissionMail(attemptId);

  // Written answers are queued for marking unless the mode is "AI only" and the AI is unavailable.
  // KEYWORD / HYBRID marking works without an OpenAI key (keywords are free and run on the server).
  const settings = await getSettings();
  const aiOn = (aiConfigured() && settings.aiEvaluationEnabled) || settings.aiEvalMode !== "AI";
  const toEvaluate: string[] = [];
  const ops: Prisma.PrismaPromise<unknown>[] = [];

  for (const q of attempt.questions) {
    if (q.evalStatus !== "PENDING") continue; // already processed (re-run safety)
    const snap = q.snapshot as unknown as QuestionSnapshot;
    if (snap.type !== "SUBJECTIVE") {
      const r = scoreObjective(snap, q.answerOptionIds, attempt.assessment.negativeMarking);
      ops.push(
        prisma.attemptQuestion.update({
          where: { id: q.id },
          data: { evalStatus: "AUTO_SCORED", autoScore: r.score, finalScore: r.score },
        }),
      );
    } else if (!q.answerText || !q.answerText.trim()) {
      ops.push(
        prisma.attemptQuestion.update({
          where: { id: q.id },
          data: { evalStatus: "AUTO_SCORED", autoScore: 0, finalScore: 0, aiFlags: ["BLANK"], aiRationale: "No answer provided." },
        }),
      );
    } else if (aiOn) {
      ops.push(prisma.attemptQuestion.update({ where: { id: q.id }, data: { evalStatus: "PENDING_AI" } }));
      toEvaluate.push(q.id);
    } else {
      // Manual fallback when AI is not configured / unavailable.
      ops.push(
        prisma.attemptQuestion.update({
          where: { id: q.id },
          data: { evalStatus: "NEEDS_REVIEW", aiFlags: ["AI_UNAVAILABLE"] },
        }),
      );
    }
  }
  ops.push(prisma.attempt.update({ where: { id: attemptId }, data: { state: "EVALUATING" } }));
  await prisma.$transaction(ops);

  for (const id of toEvaluate) await enqueue("answer.evaluate", { attemptQuestionId: id }, { dedupeKey: `eval:${id}`, maxAttempts: 4 });
  await enqueue("attempt.aggregate", { attemptId });

}

/** Step 2: AI-assisted evaluation of one subjective answer. Throws to trigger retry. */
export async function evaluateAnswer(attemptQuestionId: string, isFinalTry: boolean) {
  const aq = await prisma.attemptQuestion.findUnique({
    where: { id: attemptQuestionId },
    select: { id: true, attemptId: true, snapshot: true, answerText: true, evalStatus: true },
  });
  if (!aq || (aq.evalStatus !== "PENDING_AI" && aq.evalStatus !== "AI_FAILED")) return;
  const snap = aq.snapshot as unknown as QuestionSnapshot;

  try {
    const r = await evaluateSubjective(snap, aq.answerText ?? "");
    await prisma.attemptQuestion.update({
      where: { id: aq.id },
      data: {
        evalStatus: r.needsReview ? "NEEDS_REVIEW" : "AI_SCORED",
        aiScore: r.score,
        finalScore: r.score, // provisional until reviewed when NEEDS_REVIEW
        aiCriteria: r.criteria as unknown as Prisma.InputJsonValue,
        aiRationale: r.rationale,
        aiStrengths: r.strengths,
        aiMissing: r.missingConcepts,
        aiConfidence: r.confidence,
        aiFlags: r.flags,
        aiModel: r.model,
        aiPromptVersion: r.promptVersion,
        aiEvaluatedAt: new Date(),
        aiError: null,
      },
    });
  } catch (err) {
    const message = friendlyAiError(err);
    // Budget reached / wrong key / no credit: retrying would not help — send straight to human review.
    if (!isFinalTry && !(err instanceof AiLimitError) && !isPermanentAiError(err)) {
      await prisma.attemptQuestion.update({ where: { id: aq.id }, data: { aiError: message.slice(0, 1000) } });
      throw err;
    }
    // Final failure → human review queue (SRD §8 "AI service fallback").
    await prisma.attemptQuestion.update({
      where: { id: aq.id },
      data: { evalStatus: "AI_FAILED", aiError: message.slice(0, 1000), aiFlags: ["AI_FAILED"] },
    });
  }
  await enqueue("attempt.aggregate", { attemptId: aq.attemptId });
}

const NEEDS_HUMAN = new Set(["NEEDS_REVIEW", "AI_FAILED"]);

/** Step 3: totals, section scores and rule-based recommendation. Re-run after every review. */
export async function aggregateAttempt(attemptId: string) {
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: {
      assessment: {
        select: {
          passPercentage: true,
          conditionalPercentage: true,
          useSectionWeightage: true,
          sections: { select: { id: true, title: true, weightage: true, minPercentage: true, order: true }, orderBy: { order: "asc" } },
        },
      },
      questions: { select: { sectionId: true, snapshot: true, finalScore: true, evalStatus: true } },
    },
  });
  if (!attempt || attempt.state === "REGISTERED" || attempt.state === "IN_PROGRESS") return;
  if (attempt.questions.some((q) => q.evalStatus === "PENDING" || q.evalStatus === "PENDING_AI")) return; // not ready

  const result = aggregate({
    questions: attempt.questions.map((q) => {
      const s = q.snapshot as unknown as QuestionSnapshot;
      return {
        sectionId: q.sectionId,
        type: s.type,
        marks: s.marks,
        finalScore: q.finalScore,
        needsHuman: NEEDS_HUMAN.has(q.evalStatus),
      };
    }),
    sections: attempt.assessment.sections,
    passPercentage: attempt.assessment.passPercentage,
    conditionalPercentage: attempt.assessment.conditionalPercentage,
    useSectionWeightage: attempt.assessment.useSectionWeightage,
  });

  await prisma.attempt.update({
    where: { id: attemptId },
    data: {
      state: "EVALUATED",
      objectiveScore: result.objectiveScore,
      subjectiveScore: result.subjectiveScore,
      totalScore: result.totalScore,
      maxScore: result.maxScore,
      percentage: result.percentage,
      weightedPercentage: result.weightedPercentage,
      sectionScores: result.sectionScores as unknown as Prisma.InputJsonValue,
      scoreBreakdown: result.trace as Prisma.InputJsonValue,
      recommendation: result.recommendation,
      evaluatedAt: new Date(),
    },
  });
  await audit({ type: "SYSTEM" }, "attempt.evaluated", { type: "Attempt", id: attemptId }, {
    total: result.totalScore,
    max: result.maxScore,
    recommendation: result.recommendation,
  });
  await queueResultMail(attemptId); // first evaluation only (dedupe key) — later re-scoring does not re-send
}

/** Re-run AI evaluation for an answer (e.g. after a rubric correction). Prior scores stay in audit. */
export async function requestReEvaluation(attemptQuestionId: string) {
  if (!env().OPENAI_API_KEY && (await getSettings()).aiEvalMode === "AI")
    throw new Error("AI is not configured. Set OPENAI_API_KEY, or choose Keyword/Hybrid marking in Settings → AI.");
  await prisma.attemptQuestion.update({ where: { id: attemptQuestionId }, data: { evalStatus: "PENDING_AI" } });
  await enqueue("answer.evaluate", { attemptQuestionId }, { maxAttempts: 4 });
}
