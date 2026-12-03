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

  if (a.durationMinutes <= 0) errors.push("The test has no time set. Fix: click “Edit test settings” and enter the test time in minutes.");
  if (a.jobRoleId === null || a.jobRoleId === "") errors.push("This test is not linked to a job role, so it does not know which question bank to use. Fix: click “Edit test settings” and choose the job role.");
  if (a.sections.length === 0) errors.push("The test has no sections yet. A section is a part of the paper, e.g. “Aptitude” or “Technical”. Fix: scroll down to “Add section”, give it a name and the number of questions, and save.");
  if (a.conditionalPercentage != null && a.conditionalPercentage >= a.passPercentage)
    errors.push("The “Conditional pass %” must be lower than the “Pass mark %”. Fix: click “Edit test settings” and lower the conditional pass, or leave it empty.");

  for (const s of a.sections) {
    const label = `Section “${s.title}”`;
    if (a.jobRoleId) {
      const foreign = s.pool.filter((q) => q.jobRoleId !== a.jobRoleId).length;
      if (foreign) errors.push(`${label} has ${foreign} question(s) from a different job role. Fix: open the section and remove those questions (🗑 in the question list).`);
    }
    const approved = s.pool.filter((q) => q.status === "APPROVED" && (!a.jobRoleId || q.jobRoleId === a.jobRoleId));
    const unapproved = s.pool.length - approved.length;
    if (unapproved > 0) warnings.push(`${label} has ${unapproved} question(s) that are not approved yet. Students will not get them until someone approves them in the question bank.`);
    if (s.questionCount <= 0) errors.push(`${label} is set to give 0 questions. Fix: open “Section settings” and set “Questions” to 1 or more.`);

    const mix = s.difficultyMix;
    const mixTotal = mix ? (mix.EASY ?? 0) + (mix.MEDIUM ?? 0) + (mix.HARD ?? 0) : 0;
    if (mix && mixTotal > 0) {
      if (mixTotal !== s.questionCount) errors.push(`${label}: Easy + Medium + Hard = ${mixTotal}, but each student should get ${s.questionCount} question(s). Fix: open “Section settings” and make the three numbers add up to ${s.questionCount} (or set them all to 0 to pick any difficulty).`);
      for (const d of ["EASY", "MEDIUM", "HARD"] as DifficultyT[]) {
        const need = mix[d] ?? 0;
        const have = approved.filter((q) => q.difficulty === d).length;
        if (need > have) errors.push(`${label} needs ${need} ${d.toLowerCase()} question(s) but only ${have} are ready. Fix: add ${need - have} more ${d.toLowerCase()} question(s) — use “Fill this section with AI” or “Add from bank”.`);
      }
    } else if (approved.length < s.questionCount) {
      errors.push(`${label} needs ${s.questionCount} question(s) for each student, but only ${approved.length} ${approved.length === 1 ? "is" : "are"} ready. Fix: add at least ${s.questionCount - approved.length} more approved question(s) to this section — click “Generate & add to section” (AI), “Add from bank” or “Write a question”. Only approved questions count.`);
    }

    // Comparable randomized sets → uniform marks when selection is random.
    const marksSet = new Set(approved.map((q) => q.marks));
    const randomSelection = approved.length > s.questionCount;
    if (randomSelection && marksSet.size > 1)
      errors.push(`${label} has questions with different marks (${[...marksSet].join(", ")}). Because each student gets a random set, every question in a section must carry the same marks, otherwise some students could score more. Fix: edit the questions so they all have the same marks, or move them to a separate section.`);
    if (randomSelection && approved.length < s.questionCount * 2)
      warnings.push(`${label} has only ${approved.length} questions for ${s.questionCount} per student, so most students will see the same questions. Tip: add more questions (about double) so papers are more different.`);

    const flagged = new Map<string, number>();
    for (const q of approved) {
      const ref = `${label}, question “${q.stem.slice(0, 50)}…”`;
      if (q.type === "SUBJECTIVE") {
        const rubric = (q.rubric as unknown as RubricCriterion[] | null) ?? [];
        if (!rubric.length && !q.expectedAnswer) errors.push(`${ref} is a written-answer question without a model answer or marking guide, so it cannot be marked. Fix: open the question and add the expected answer.`);
        if (rubric.length) {
          const sum = rubric.reduce((x, r) => x + Number(r.maxMarks || 0), 0);
          if (Math.abs(sum - q.marks) > 0.001) errors.push(`${ref}: the marking guide adds up to ${sum} marks but the question is worth ${q.marks}. Fix: open the question and make them equal.`);
        }
      } else {
        const opts = (q.options as unknown as { id: string }[] | null) ?? [];
        if (opts.length < 2) errors.push(`${ref} has fewer than 2 answer options. Fix: open the question and add options.`);
        if (!q.correctOptionIds.length || q.correctOptionIds.some((c) => !opts.some((o) => o.id === c)))
          errors.push(`${ref} has no correct answer marked. Fix: open the question and tick the right option.`);
      }
      for (const f of q.flags) flagged.set(f, (flagged.get(f) ?? 0) + 1);
    }

    if (flagged.size) {
      const n = approved.filter((q) => q.flags.length).length;
      const why = [...flagged.entries()].map(([f, c]) => `${c} ${f.toLowerCase().replace(/_/g, " ")}`).join(", ");
      warnings.push(`${label}: the AI asked for a second look at ${n} question(s) (${why}). You can open them from the list below — publishing is still allowed.`);
    }
    const marks = approved.length ? [...marksSet][0] : 0;
    totalMarks += randomSelection || mixTotal > 0 ? marks * s.questionCount : approved.reduce((x, q) => x + q.marks, 0);
    totalQuestions += s.questionCount;
  }

  return { ok: errors.length === 0, errors, warnings, totalMarks, totalQuestions };
}
