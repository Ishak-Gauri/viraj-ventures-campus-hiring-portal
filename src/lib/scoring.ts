// Deterministic, auditable scoring (SRD §5.6, §5.9). Pure functions — no I/O.
import type { QuestionSnapshot, RecommendationT, SectionScore } from "./types";

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface ObjectiveResult {
  score: number;
  outcome: "CORRECT" | "INCORRECT" | "UNANSWERED";
}

/**
 * Objective scoring against the frozen answer key. AI never touches this.
 * - Unanswered → 0
 * - Single choice / true-false: exact match → full marks
 * - Multiple choice: exact set match → full marks (all-or-nothing)
 * - Wrong answer → −negativeMarks when negative marking is enabled, else 0
 */
export function scoreObjective(
  q: Pick<QuestionSnapshot, "type" | "correctOptionIds" | "marks" | "negativeMarks">,
  answerOptionIds: string[],
  negativeMarking: boolean,
): ObjectiveResult {
  const answer = [...new Set(answerOptionIds)];
  if (answer.length === 0) return { score: 0, outcome: "UNANSWERED" };

  const key = new Set(q.correctOptionIds);
  let correct: boolean;
  if (q.type === "MULTIPLE_CHOICE") {
    correct = answer.length === key.size && answer.every((a) => key.has(a));
  } else {
    correct = answer.length === 1 && key.has(answer[0]);
  }
  if (correct) return { score: q.marks, outcome: "CORRECT" };
  return { score: negativeMarking ? -Math.abs(q.negativeMarks || 0) : 0, outcome: "INCORRECT" };
}

/** Clamp an AI/reviewer subjective score into [0, max] and to 0.25 granularity. */
export function clampSubjective(score: number, max: number): number {
  if (!Number.isFinite(score)) return 0;
  const c = Math.min(Math.max(score, 0), max);
  return Math.round(c * 4) / 4;
}

export interface AggregateInput {
  questions: Array<{
    sectionId: string;
    type: QuestionSnapshot["type"];
    marks: number;
    finalScore: number | null;
    needsHuman: boolean; // pending AI, needs review, AI failed
  }>;
  sections: Array<{ id: string; title: string; weightage: number; minPercentage: number | null }>;
  passPercentage: number;
  conditionalPercentage: number | null;
  useSectionWeightage: boolean;
}

export interface AggregateResult {
  objectiveScore: number;
  subjectiveScore: number;
  totalScore: number;
  maxScore: number;
  percentage: number;
  weightedPercentage: number;
  sectionScores: SectionScore[];
  recommendation: RecommendationT;
  trace: Record<string, unknown>;
}

/**
 * Overall percentage = total obtained ÷ maximum marks × 100 (SRD §5.9).
 * With section weightage enabled, qualification uses Σ(section% × weight) ÷ Σweight.
 * Rejected is never produced here — that is an HR decision.
 */
export function aggregate(input: AggregateInput): AggregateResult {
  let objective = 0;
  let subjective = 0;
  let max = 0;
  let pendingHuman = false;
  const bySection = new Map<string, { obtained: number; max: number }>();

  for (const q of input.questions) {
    const s = q.finalScore ?? 0;
    if (q.type === "SUBJECTIVE") subjective += s;
    else objective += s;
    max += q.marks;
    if (q.needsHuman) pendingHuman = true;
    const cur = bySection.get(q.sectionId) ?? { obtained: 0, max: 0 };
    cur.obtained += s;
    cur.max += q.marks;
    bySection.set(q.sectionId, cur);
  }

  const total = objective + subjective;
  const percentage = max > 0 ? Math.max(0, (total / max) * 100) : 0;

  const sectionScores: SectionScore[] = input.sections
    .filter((s) => bySection.has(s.id))
    .map((s) => {
      const v = bySection.get(s.id)!;
      const pct = v.max > 0 ? Math.max(0, (v.obtained / v.max) * 100) : 0;
      return {
        sectionId: s.id,
        title: s.title,
        obtained: round2(v.obtained),
        max: round2(v.max),
        percentage: round2(pct),
        weightage: s.weightage,
        minPercentage: s.minPercentage,
        passed: s.minPercentage == null || pct >= s.minPercentage,
      };
    });

  const wSum = sectionScores.reduce((a, s) => a + (s.weightage > 0 ? s.weightage : 0), 0);
  const weighted =
    wSum > 0
      ? sectionScores.reduce((a, s) => a + s.percentage * (s.weightage > 0 ? s.weightage : 0), 0) / wSum
      : percentage;

  const basis = input.useSectionWeightage ? weighted : percentage;
  const failedSections = sectionScores.filter((s) => !s.passed).map((s) => s.title);

  let recommendation: RecommendationT;
  let reason: string;
  if (pendingHuman) {
    recommendation = "PENDING_HR_REVIEW";
    reason = "One or more subjective answers still require human review.";
  } else if (failedSections.length > 0) {
    recommendation = "NOT_QUALIFIED";
    reason = `Below section cut-off: ${failedSections.join(", ")}.`;
  } else if (basis >= input.passPercentage) {
    recommendation = "QUALIFIED";
    reason = `${round2(basis)}% ≥ pass mark ${input.passPercentage}%.`;
  } else if (input.conditionalPercentage != null && basis >= input.conditionalPercentage) {
    recommendation = "CONDITIONALLY_SELECTED";
    reason = `${round2(basis)}% is between conditional mark ${input.conditionalPercentage}% and pass mark ${input.passPercentage}%.`;
  } else {
    recommendation = "NOT_QUALIFIED";
    reason = `${round2(basis)}% < pass mark ${input.passPercentage}%.`;
  }

  return {
    objectiveScore: round2(objective),
    subjectiveScore: round2(subjective),
    totalScore: round2(total),
    maxScore: round2(max),
    percentage: round2(percentage),
    weightedPercentage: round2(weighted),
    sectionScores,
    recommendation,
    trace: {
      formula: input.useSectionWeightage
        ? "weighted = Σ(section% × weight) / Σweight"
        : "percentage = total / max × 100",
      basis: round2(basis),
      passPercentage: input.passPercentage,
      conditionalPercentage: input.conditionalPercentage,
      failedSections,
      reason,
      computedAt: new Date().toISOString(),
    },
  };
}
