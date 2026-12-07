import { test } from "node:test";
import assert from "node:assert/strict";
import { denseRank, sectionMarks, sectionTitles } from "../leaderboard";

test("same score shares the rank; next score gets the next rank", () => {
  const r = denseRank(
    [
      { n: "A", s: 15 },
      { n: "B", s: 16 },
      { n: "C", s: 16 },
      { n: "D", s: null },
      { n: "E", s: 10 },
    ],
    (x) => x.s,
  );
  assert.deepEqual(
    r.map((x) => [x.n, x.rank, x.tied]),
    [
      ["B", 1, true],
      ["C", 1, true],
      ["A", 2, false],
      ["E", 3, false],
    ],
  );
});

test("tiny float differences count as a tie", () => {
  const r = denseRank([{ s: 72 }, { s: 72.000001 }], (x) => x.s);
  assert.deepEqual(r.map((x) => x.rank), [1, 1]);
});

test("section titles keep test order; marks show obtained / max", () => {
  const sec = (title: string, obtained: number, max: number) => ({ sectionId: title, title, obtained, max, percentage: 0, weightage: 0, minPercentage: null, passed: true });
  assert.deepEqual(sectionTitles([[sec("Aptitude", 5, 10), sec("Coding", 3, 5)], [sec("Aptitude", 1, 10), sec("English", 2, 5)]]), ["Aptitude", "Coding", "English"]);
  assert.equal(sectionMarks([sec("Aptitude", 7.5, 10)], "Aptitude"), "7.5 / 10");
  assert.equal(sectionMarks([sec("Aptitude", 7, 10)], "Coding"), "—");
});
