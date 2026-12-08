import { test } from "node:test";
import assert from "node:assert/strict";
import { audienceInstruction, EXPERIENCE_LEVELS, experienceLabel, experienceYears, levelForYears } from "../experience-levels";
import { aiGenerateSchema } from "../validators";

test("levels run from Fresher to 10+ years", () => {
  assert.equal(EXPERIENCE_LEVELS.length, 11);
  assert.equal(experienceLabel("FRESHER"), "Fresher (no experience)");
  assert.equal(experienceLabel("Y1"), "1 year");
  assert.equal(experienceLabel("Y5"), "5 years");
  assert.equal(experienceLabel("Y10"), "10+ years");
});

test("slider years map to levels and back", () => {
  for (let y = 0; y <= 10; y++) assert.equal(experienceYears(levelForYears(y)), y);
  assert.equal(levelForYears(-3), "FRESHER");
  assert.equal(levelForYears(25), "Y10");
});

test("old values still work", () => {
  assert.equal(experienceYears("JUNIOR"), 1);
  assert.equal(experienceYears("EXPERIENCED"), 3);
});

test("prompt line matches the years", () => {
  assert.match(audienceInstruction("FRESHER"), /no work experience/);
  assert.match(audienceInstruction("Y4"), /about 4 years/);
  assert.match(audienceInstruction("Y10"), /10 or more years/);
});

test("AI form accepts the new levels and rejects junk", () => {
  const base = { subject: "SQL", topic: "Joins", count: 2, difficulty: "EASY", type: "SINGLE_CHOICE", marks: 1 };
  assert.equal(aiGenerateSchema.safeParse({ ...base, audience: "Y7" }).success, true);
  assert.equal(aiGenerateSchema.safeParse({ ...base, audience: "Y11" }).success, false);
});
