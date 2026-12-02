import type { Question } from "@prisma/client";
import { prisma } from "./db";
import type { DifficultyT, QuestionOption, QuestionSnapshot, RubricCriterion } from "./types";

export interface Blueprint {
  assessmentId: string;
  version: number;
  status: string;
  durationMinutes: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  sections: Array<{
    id: string;
    title: string;
    order: number;
    questionCount: number;
    difficultyMix: Partial<Record<DifficultyT, number>> | null;
    pool: Question[];
  }>;
}

const TTL_MS = 60_000;
const cache = new Map<string, { at: number; data: Blueprint }>();

/**
 * Load an assessment's blueprint + approved question pools. Cached per process for 60s so
 * thousands of simultaneous "Start" clicks don't each reload the question bank.
 * Published assessments are immutable (edits create a new version), so caching is safe.
 */
export async function loadBlueprint(assessmentId: string, { fresh = false } = {}): Promise<Blueprint> {
  const hit = cache.get(assessmentId);
  if (!fresh && hit && Date.now() - hit.at < TTL_MS) return hit.data;

  const a = await prisma.assessment.findUniqueOrThrow({
    where: { id: assessmentId },
    include: {
      sections: {
        orderBy: { order: "asc" },
        include: { pool: { include: { question: true } } },
      },
    },
  });

  const data: Blueprint = {
    assessmentId: a.id,
    version: a.version,
    status: a.status,
    durationMinutes: a.durationMinutes,
    shuffleQuestions: a.shuffleQuestions,
    shuffleOptions: a.shuffleOptions,
    sections: a.sections.map((s) => ({
      id: s.id,
      title: s.title,
      order: s.order,
      questionCount: s.questionCount,
      difficultyMix: (s.difficultyMix as Partial<Record<DifficultyT, number>> | null) ?? null,
      pool: s.pool.map((p) => p.question).filter((q) => q.status === "APPROVED"),
    })),
  };
  cache.set(assessmentId, { at: Date.now(), data });
  return data;
}

export function invalidateBlueprint(assessmentId: string) {
  cache.delete(assessmentId);
}

export function toSnapshot(q: Omit<Question, "options"> & { options: unknown }, section: { id: string; title: string }): QuestionSnapshot {
  return {
    questionId: q.id,
    version: q.version,
    type: q.type,
    stem: q.stem,
    options: (q.options as unknown as QuestionOption[] | null) ?? [],
    correctOptionIds: q.correctOptionIds,
    marks: q.marks,
    negativeMarks: q.negativeMarks,
    minWords: q.minWords,
    maxWords: q.maxWords,
    expectedAnswer: q.expectedAnswer,
    rubric: (q.rubric as unknown as RubricCriterion[] | null) ?? null,
    difficulty: q.difficulty,
    topic: q.topic,
    sectionId: section.id,
    sectionTitle: section.title,
  };
}
