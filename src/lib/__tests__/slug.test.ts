import { test } from "node:test";
import assert from "node:assert/strict";
import { assessmentSlugBase, slugify } from "../slug";

test("readable test paper addresses", () => {
  assert.equal(slugify("Sales Manager Assessment"), "sales-manager-assessment");
  assert.equal(slugify("  Aptitude & Reasoning — 2027!! "), "aptitude-reasoning-2027");
  assert.equal(slugify("Café Manager"), "cafe-manager");
  assert.equal(assessmentSlugBase("Sales Manager Assessment", 1), "sales-manager-assessment");
  assert.equal(assessmentSlugBase("Sales Manager Assessment", 3), "sales-manager-assessment-v3");
  assert.equal(assessmentSlugBase("!!!", 1), "test-paper");
  assert.equal(assessmentSlugBase("New", 1), "new-test");
  assert.ok(slugify("x".repeat(200)).length <= 70);
});
