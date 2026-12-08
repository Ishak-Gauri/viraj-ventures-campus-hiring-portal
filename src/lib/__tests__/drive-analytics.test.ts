import { test } from "node:test";
import assert from "node:assert/strict";
import { driveAnalytics, type AnalyticsRow } from "../drive-analytics";

const sec = (title: string, obtained: number, max: number, passed = true) => ({ sectionId: title, title, obtained, max, percentage: (obtained / max) * 100, weightage: 0, minPercentage: null, passed });
const row = (o: Partial<AnalyticsRow>): AnalyticsRow => ({
  college: "IIT",
  role: "Dev",
  state: "EVALUATED",
  percentage: 50,
  timeTakenSec: 600,
  recommendation: "QUALIFIED",
  hrDecision: "UNDECIDED",
  tabSwitchCount: 0,
  sectionScores: [sec("Aptitude", 5, 10)],
  ...o,
});

test("funnel, averages, buckets and sections", () => {
  const a = driveAnalytics([
    row({ percentage: 80, sectionScores: [sec("Aptitude", 8, 10)] }),
    row({ percentage: 40, recommendation: "NOT_QUALIFIED", sectionScores: [sec("Aptitude", 4, 10, false)], tabSwitchCount: 2 }),
    row({ state: "REGISTERED", percentage: null, recommendation: null, sectionScores: null, timeTakenSec: null, college: "NIT" }),
  ]);
  assert.equal(a.registered, 3);
  assert.equal(a.completed, 2);
  assert.equal(a.evaluated, 2);
  assert.equal(a.avgPct, 60);
  assert.equal(a.topPct, 80);
  assert.equal(a.tabSwitchers, 1);
  assert.equal(a.buckets[8].count, 1); // 80–90 %
  assert.equal(a.buckets[4].count, 1); // 40–50 %
  assert.deepEqual(a.sections[0], { title: "Aptitude", candidates: 2, avgPct: 60, avgObtained: 6, max: 10, belowCutoff: 1 });
  assert.equal(a.colleges.find((c) => c.name === "IIT")?.qualified, 1);
  assert.equal(a.colleges.find((c) => c.name === "NIT")?.completed, 0);
});

test("100 % lands in the top bucket; empty drive gives nulls", () => {
  assert.equal(driveAnalytics([row({ percentage: 100 })]).buckets[9].count, 1);
  const e = driveAnalytics([]);
  assert.equal(e.avgPct, null);
  assert.equal(e.completionRate, null);
});
