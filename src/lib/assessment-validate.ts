// Pre-publish validation (SRD §5.2): sections, pools, keys, rubrics, marks consistency.
import type { Question } from "@prisma/client";
import type { DifficultyT, RubricCriterion } from "./types";

export interface ValidationInput {
  jobRoleId?: string | null;
  durationMinutes: number;
  passPercentage: number;
  conditionalPercentage: number | null;
  sections: Array<{
    title: string;
    questionCount: number;
    difficultyMix: Partial<Record<DifficultyT, number>> | null;
    pool: Question[];
  }>;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  totalMarks: number;
  totalQuestions: number;
}

export function validateForPublish(a: ValidationInput): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  let totalMarks = 0;
  let totalQuestions = 0;

  if (a.durationMinutes <= 0) errors.push("Duration must be greater than 0.");
  if (a.jobRoleId === null || a.jobRoleId === "") errors.push("Assign a job role to this assessment (Settings → Job role).");
  if (a.sections.length === 0) errors.push("Add at least one section.");
  if (a.conditionalPercentage != null && a.conditionalPercentage >= a.passPercentage)
    errors.push("Conditional percentage must be below the pass percentage.");

  for (const s of a.sections) {
    const label = `Section "${s.title}"`;
    if (a.jobRoleId) {
      const foreign = s.pool.filter((q) => q.jobRoleId !== a.jobRoleId).length;
      if (foreign) errors.push(`${label}: ${foreign} question(s) belong to a different job role — remove them.`);
    }
    const approved = s.pool.filter((q) => q.status === "APPROVED" && (!a.jobRoleId || q.jobRoleId === a.jobRoleId));
    const unapproved = s.pool.length - approved.length;
    if (unapproved > 0) warnings.push(`${label}: ${unapproved} unapproved question(s) in the pool will be ignored.`);
    if (s.questionCount <= 0) errors.push(`${label}: question count must be at least 1.`);

    const mix = s.difficultyMix;
    const mixTotal = mix ? (mix.EASY ?? 0) + (mix.MEDIUM ?? 0) + (mix.HARD ?? 0) : 0;
    if (mix && mixTotal > 0) {
      if (mixTotal !== s.questionCount) errors.push(`${label}: difficulty mix (${mixTotal}) must equal question count (${s.questionCount}).`);
      for (const d of ["EASY", "MEDIUM", "HARD"] as DifficultyT[]) {
        const need = mix[d] ?? 0;
        const have = approved.filter((q) => q.difficulty === d).length;
        if (need > have) errors.push(`${label}: needs ${need} ${d.toLowerCase()} question(s), only ${have} approved.`);
      }
    } else if (approved.length < s.questionCount) {
      errors.push(`${label}: needs ${s.questionCount} question(s), only ${approved.length} approved in pool.`);
    }

    // Comparable randomized sets → uniform marks when selection is random.
    const marksSet = new Set(approved.map((q) => q.marks));
    const randomSelection = approved.length > s.questionCount;
    if (randomSelection && marksSet.size > 1)
      errors.push(`${label}: questions are randomly selected, so all pool questions must carry the same marks (found ${[...marksSet].join(", ")}).`);
    if (randomSelection && approved.length < s.questionCount * 2)
      warnings.push(`${label}: pool is less than 2× the question count — candidates will see many of the same questions.`);

    for (const q of approved) {
      const ref = `${label}, question "${q.stem.slice(0, 50)}…"`;
      if (q.type === "SUBJECTIVE") {
        const rubric = (q.rubric as unknown as RubricCriterion[] | null) ?? [];
        if (!rubric.length && !q.expectedAnswer) errors.push(`${ref}: missing rubric / expected answer.`);
        if (rubric.length) {
          const sum = rubric.reduce((x, r) => x + Number(r.maxMarks || 0), 0);
          if (Math.abs(sum - q.marks) > 0.001) errors.push(`${ref}: rubric totals ${sum} but question is worth ${q.marks}.`);
        }
      } else {
        const opts = (q.options as unknown as { id: string }[] | null) ?? [];
        if (opts.length < 2) errors.push(`${ref}: needs at least 2 options.`);
        if (!q.correctOptionIds.length || q.correctOptionIds.some((c) => !opts.some((o) => o.id === c)))
          errors.push(`${ref}: answer key is missing or invalid.`);
      }
      if (q.flags.length) warnings.push(`${ref}: flagged ${q.flags.join(", ")}.`);
    }

    const marks = approved.length ? [...marksSet][0] : 0;
    totalMarks += randomSelection || mixTotal > 0 ? marks * s.questionCount : approved.reduce((x, q) => x + q.marks, 0);
    totalQuestions += s.questionCount;
  }

  return { ok: errors.length === 0, errors, warnings, totalMarks, totalQuestions };
}
