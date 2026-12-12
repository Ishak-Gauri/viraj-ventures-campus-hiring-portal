import { test } from "node:test";
import assert from "node:assert/strict";
import { candidateYearChoices, effectiveExperience, experienceProblem, experienceRuleText, hasOwnExperience, isYearRun, yearRange, yearsText } from "../eligibility";
import { experienceText } from "../experience-levels";
import { driveInputSchema, registrationSchema } from "../validators";

const now = new Date("2026-12-07T10:00:00Z");

test("graduation years: range, text and the candidate's list", () => {
  assert.deepEqual(yearRange(2024, 2026), [2026, 2025, 2024]);
  assert.deepEqual(yearRange(2026, 2024), [2026, 2025, 2024]);
  assert.equal(yearsText([2027, 2025, 2026]), "2025–2027");
  assert.equal(yearsText([2020, 2024]), "2020, 2024");
  assert.equal(yearsText([]), "Any year");
  assert.equal(isYearRun([2025, 2026, 2027]), true);
  assert.equal(isYearRun([2020, 2024]), false);
  assert.deepEqual(candidateYearChoices([2025, 2027, 2025], now), [2027, 2025]);
  const open = candidateYearChoices([], now);
  assert.equal(open[0], 2030);
  assert.equal(open[open.length - 1], 2006); // 20 years back: experienced candidates can apply
});

test("experience rule text", () => {
  assert.equal(experienceRuleText(null, null), null);
  assert.equal(experienceRuleText(0, 0), "Freshers only");
  assert.equal(experienceRuleText(0, 2), "Fresher to 2 years");
  assert.equal(experienceRuleText(3, null), "3 years or more");
  assert.equal(experienceRuleText(2, 5), "2 to 5 years");
});

test("experience check: inside the range passes, outside is refused", () => {
  assert.equal(experienceProblem(0, 0, 0), null);
  assert.match(experienceProblem(2, 0, 0) ?? "", /Freshers only/);
  assert.equal(experienceProblem(4, 2, 5), null);
  assert.match(experienceProblem(1, 2, 5) ?? "", /2 to 5 years/);
  assert.equal(experienceProblem(10, 5, null), null);
  assert.equal(experienceProblem(7, null, null), null);
  assert.equal(experienceText(0), "Fresher");
  assert.equal(experienceText(10), "10+ years");
});

const drive = { name: "Test drive", code: "test-drive", status: "DRAFT" };

test("drive form: experience limits are optional, 0–10, and min ≤ max", () => {
  const empty = driveInputSchema.parse({ ...drive, minExperienceYears: "", maxExperienceYears: null });
  assert.equal(empty.minExperienceYears, null);
  assert.equal(empty.maxExperienceYears, null);
  const ok = driveInputSchema.parse({ ...drive, minExperienceYears: "2", maxExperienceYears: "5" });
  assert.equal(ok.minExperienceYears, 2);
  assert.equal(ok.maxExperienceYears, 5);
  assert.equal(driveInputSchema.safeParse({ ...drive, minExperienceYears: "5", maxExperienceYears: "2" }).success, false);
  assert.equal(driveInputSchema.safeParse({ ...drive, maxExperienceYears: "11" }).success, false);
  assert.deepEqual(driveInputSchema.parse({ ...drive, graduationYears: ["2012", "2013"] }).graduationYears, [2012, 2013]);
});

test("registration: experience years 0–10, default fresher", () => {
  const base = {
    driveCode: "test-drive",
    rollNumber: "CS-2021-01",
    fullName: "Asha Verma",
    email: "asha@example.com",
    mobile: "9876543210",
    college: "IIT Roorkee",
    course: "B.Tech",
    specialization: "Computer Science",
    graduationYear: "2016",
    consent: true,
  };
  assert.equal(registrationSchema.parse(base).experienceYears, 0);
  assert.equal(registrationSchema.parse({ ...base, experienceYears: 8 }).experienceYears, 8);
  assert.equal(registrationSchema.safeParse({ ...base, experienceYears: 12 }).success, false);
});

test("job role experience rule overrides the drive rule", () => {
  const drive = { minExperienceYears: 0, maxExperienceYears: 2 };
  // Role without its own rule → the drive's rule
  assert.equal(hasOwnExperience({ minExperienceYears: null, maxExperienceYears: null }), false);
  assert.deepEqual(effectiveExperience(drive, { minExperienceYears: null, maxExperienceYears: null }), { min: 0, max: 2 });
  assert.deepEqual(effectiveExperience(drive, null), { min: 0, max: 2 });
  // Role with its own rule → that rule
  const senior = { minExperienceYears: 5, maxExperienceYears: null };
  assert.equal(hasOwnExperience(senior), true);
  const r = effectiveExperience(drive, senior);
  assert.deepEqual(r, { min: 5, max: null });
  assert.equal(experienceProblem(6, r.min, r.max), null);
  assert.match(experienceProblem(1, r.min, r.max, "QA Engineer") ?? "", /needed for QA Engineer/);
});
