// Candidate question-set builder (SRD §5.5). Pure + seeded → reproducible for audit.
import type { DifficultyT, QuestionOption, QuestionTypeT } from "./types";

/** Deterministic 32-bit PRNG seeded from a string (e.g. the attempt id). */
export function seededRng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(arr: readonly T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const POSITIONAL = /\b(all|none|both|neither)\s+(of\s+)?(the\s+)?(above|these|options)\b|\b(a|b|c|d)\s+and\s+(a|b|c|d)\b/i;

/** Options can be shuffled unless the question is true/false or an option refers to position. */
export function canShuffleOptions(type: QuestionTypeT, options: QuestionOption[]): boolean {
  if (type === "TRUE_FALSE" || type === "SUBJECTIVE") return false;
  return !options.some((o) => POSITIONAL.test(o.text));
}

export interface PoolQuestion {
  id: string;
  type: QuestionTypeT;
  difficulty: DifficultyT;
  options: QuestionOption[];
}

export interface BlueprintSection<Q extends PoolQuestion = PoolQuestion> {
  id: string;
  order: number;
  questionCount: number;
  difficultyMix: Partial<Record<DifficultyT, number>> | null;
  pool: Q[];
}

export interface AssignedQuestion<Q extends PoolQuestion = PoolQuestion> {
  sectionId: string;
  question: Q;
  optionOrder: string[];
}

/**
 * Build a candidate's question set:
 *  - sections keep their configured order (comparable sets across candidates)
 *  - per section, pick `questionCount` questions (respecting difficultyMix when set)
 *  - optionally shuffle question order within a section and option order per question
 */
export function buildQuestionSet<Q extends PoolQuestion>(
  sections: BlueprintSection<Q>[],
  opts: { seed: string; shuffleQuestions: boolean; shuffleOptions: boolean },
): AssignedQuestion<Q>[] {
  const rng = seededRng(opts.seed);
  const out: AssignedQuestion<Q>[] = [];

  for (const section of [...sections].sort((a, b) => a.order - b.order)) {
    let picked: Q[] = [];
    const mix = section.difficultyMix;
    if (mix && Object.values(mix).some((n) => (n ?? 0) > 0)) {
      for (const diff of ["EASY", "MEDIUM", "HARD"] as DifficultyT[]) {
        const n = mix[diff] ?? 0;
        if (n <= 0) continue;
        const bucket = section.pool.filter((q) => q.difficulty === diff).sort((a, b) => a.id.localeCompare(b.id));
        if (bucket.length < n) throw new Error(`Section ${section.id}: needs ${n} ${diff} questions, pool has ${bucket.length}`);
        picked.push(...shuffle(bucket, rng).slice(0, n));
      }
    } else {
      if (section.pool.length < section.questionCount)
        throw new Error(`Section ${section.id}: needs ${section.questionCount} questions, pool has ${section.pool.length}`);
      // Stable pool order (by id) so the same seed always produces the same set.
      const stable = [...section.pool].sort((a, b) => a.id.localeCompare(b.id));
      picked = shuffle(stable, rng).slice(0, section.questionCount);
    }

    picked = opts.shuffleQuestions ? shuffle(picked, rng) : picked.sort((a, b) => a.id.localeCompare(b.id));

    for (const q of picked) {
      const ids = q.options.map((o) => o.id);
      const optionOrder = opts.shuffleOptions && canShuffleOptions(q.type, q.options) ? shuffle(ids, rng) : ids;
      out.push({ sectionId: section.id, question: q, optionOrder });
    }
  }
  return out;
}
