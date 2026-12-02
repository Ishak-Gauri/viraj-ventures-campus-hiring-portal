import { test } from "node:test";
import assert from "node:assert/strict";
import { aggregate, clampSubjective, scoreObjective } from "../scoring";
import { buildQuestionSet, canShuffleOptions } from "../randomize";

const mcq = { type: "SINGLE_CHOICE" as const, correctOptionIds: ["b"], marks: 2, negativeMarks: 0.5 };

test("objective: correct / wrong / unanswered / negative marking", () => {
  assert.deepEqual(scoreObjective(mcq, ["b"], true), { score: 2, outcome: "CORRECT" });
  assert.deepEqual(scoreObjective(mcq, ["a"], true), { score: -0.5, outcome: "INCORRECT" });
  assert.deepEqual(scoreObjective(mcq, ["a"], false), { score: 0, outcome: "INCORRECT" });
  assert.deepEqual(scoreObjective(mcq, [], true), { score: 0, outcome: "UNANSWERED" });
});

test("objective: multiple choice is exact-set", () => {
  const m = { type: "MULTIPLE_CHOICE" as const, correctOptionIds: ["a", "c"], marks: 3, negativeMarks: 0 };
  assert.equal(scoreObjective(m, ["c", "a"], false).score, 3);
  assert.equal(scoreObjective(m, ["a"], false).score, 0);
  assert.equal(scoreObjective(m, ["a", "b", "c"], false).score, 0);
});

test("subjective clamp never exceeds max", () => {
  assert.equal(clampSubjective(12, 10), 10);
  assert.equal(clampSubjective(-1, 10), 0);
  assert.equal(clampSubjective(3.3, 10), 3.25);
  assert.equal(clampSubjective(Number.NaN, 10), 0);
});

test("aggregate: SRD Appendix B example 72/100 = 72%", () => {
  const r = aggregate({
    questions: [
      { sectionId: "s1", type: "SINGLE_CHOICE", marks: 50, finalScore: 40, needsHuman: false },
      { sectionId: "s2", type: "SUBJECTIVE", marks: 50, finalScore: 32, needsHuman: false },
    ],
    sections: [
      { id: "s1", title: "Aptitude", weightage: 1, minPercentage: null },
      { id: "s2", title: "Technical", weightage: 1, minPercentage: null },
    ],
    passPercentage: 60,
    conditionalPercentage: 50,
    useSectionWeightage: false,
  });
  assert.equal(r.percentage, 72);
  assert.equal(r.totalScore, 72);
  assert.equal(r.recommendation, "QUALIFIED");
});

test("aggregate: section cut-off, conditional band, pending review", () => {
  const base = {
    sections: [
      { id: "s1", title: "A", weightage: 1, minPercentage: 40 },
      { id: "s2", title: "B", weightage: 1, minPercentage: null },
    ],
    passPercentage: 60,
    conditionalPercentage: 50,
    useSectionWeightage: false,
  };
  const cut = aggregate({ ...base, questions: [
    { sectionId: "s1", type: "SINGLE_CHOICE", marks: 10, finalScore: 3, needsHuman: false },
    { sectionId: "s2", type: "SINGLE_CHOICE", marks: 10, finalScore: 10, needsHuman: false },
  ]});
  assert.equal(cut.recommendation, "NOT_QUALIFIED");
  const cond = aggregate({ ...base, questions: [
    { sectionId: "s1", type: "SINGLE_CHOICE", marks: 10, finalScore: 5, needsHuman: false },
    { sectionId: "s2", type: "SINGLE_CHOICE", marks: 10, finalScore: 6, needsHuman: false },
  ]});
  assert.equal(cond.recommendation, "CONDITIONALLY_SELECTED");
  const pend = aggregate({ ...base, questions: [
    { sectionId: "s1", type: "SUBJECTIVE", marks: 10, finalScore: 9, needsHuman: true },
  ]});
  assert.equal(pend.recommendation, "PENDING_HR_REVIEW");
});

test("randomization is reproducible and respects blueprint", () => {
  const pool = Array.from({ length: 20 }, (_, i) => ({
    id: `q${String(i).padStart(2, "0")}`,
    type: "SINGLE_CHOICE" as const,
    difficulty: (["EASY", "MEDIUM", "HARD"] as const)[i % 3],
    options: [{ id: "a", text: "1" }, { id: "b", text: "2" }, { id: "c", text: "3" }],
  }));
  const sections = [{ id: "s", order: 0, questionCount: 6, difficultyMix: { EASY: 2, MEDIUM: 2, HARD: 2 }, pool }];
  const opts = { seed: "attempt-1", shuffleQuestions: true, shuffleOptions: true };
  const a = buildQuestionSet(sections, opts);
  const b = buildQuestionSet(sections, opts);
  assert.deepEqual(a.map((x) => [x.question.id, x.optionOrder]), b.map((x) => [x.question.id, x.optionOrder]));
  assert.equal(a.length, 6);
  for (const d of ["EASY", "MEDIUM", "HARD"]) assert.equal(a.filter((x) => x.question.difficulty === d).length, 2);
  assert.equal(new Set(a.map((x) => x.question.id)).size, 6);
  const c = buildQuestionSet(sections, { ...opts, seed: "attempt-2" });
  assert.notDeepEqual(a.map((x) => x.question.id), c.map((x) => x.question.id));
});

test("positional options are never shuffled", () => {
  assert.equal(canShuffleOptions("SINGLE_CHOICE", [{ id: "a", text: "x" }, { id: "b", text: "All of the above" }]), false);
  assert.equal(canShuffleOptions("TRUE_FALSE", [{ id: "t", text: "True" }, { id: "f", text: "False" }]), false);
  assert.equal(canShuffleOptions("SINGLE_CHOICE", [{ id: "a", text: "x" }, { id: "b", text: "y" }]), true);
});
