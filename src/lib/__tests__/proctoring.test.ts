import { test } from "node:test";
import assert from "node:assert/strict";
import { describeDefaultRule, proctorRule, tabRuleText } from "../proctoring";

const settings = { tabSwitchPolicy: "WARN" as const, tabSwitchWarnings: 2, tabSwitchStrictFocus: false };

test("drive without its own rule follows Settings", () => {
  assert.deepEqual(proctorRule(settings, null), { policy: "WARN", warnings: 2, strictFocus: false });
  assert.deepEqual(proctorRule(settings, { tabSwitchPolicy: null, tabSwitchWarnings: null }), { policy: "WARN", warnings: 2, strictFocus: false });
});

test("drive rule overrides Settings: strict, warn-first (1–5 warnings), off", () => {
  assert.equal(proctorRule(settings, { tabSwitchPolicy: "SUBMIT" }).policy, "SUBMIT");
  assert.equal(proctorRule(settings, { tabSwitchPolicy: "SUBMIT" }).warnings, 0);
  assert.deepEqual(proctorRule(settings, { tabSwitchPolicy: "WARN", tabSwitchWarnings: 1 }), { policy: "WARN", warnings: 1, strictFocus: false });
  assert.equal(proctorRule(settings, { tabSwitchPolicy: "WARN", tabSwitchWarnings: null }).warnings, 1, "warn-first defaults to one warning");
  assert.equal(proctorRule(settings, { tabSwitchPolicy: "WARN", tabSwitchWarnings: 99 }).warnings, 5);
  assert.equal(proctorRule(settings, { tabSwitchPolicy: "OFF" }).policy, "OFF");
  assert.equal(proctorRule(settings, { tabSwitchPolicy: "something-else" }).policy, "WARN", "unknown value falls back to Settings");
});

test("candidate-facing text matches the rule", () => {
  assert.match(tabRuleText(proctorRule(settings, { tabSwitchPolicy: "SUBMIT" }))!, /immediately submit/);
  assert.match(tabRuleText(proctorRule(settings, { tabSwitchPolicy: "WARN", tabSwitchWarnings: 1 }))!, /1 warning for/);
  assert.equal(tabRuleText(proctorRule(settings, { tabSwitchPolicy: "OFF" })), null);
  assert.match(tabRuleText(settings)!, /2 warnings/);
  assert.match(describeDefaultRule(settings), /2 warnings, then submit/);
});
