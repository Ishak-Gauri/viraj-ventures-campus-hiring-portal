import { test } from "node:test";
import assert from "node:assert/strict";
import { costUsd, estimateTokens, priceFor, UNKNOWN_MODEL_PRICE } from "../ai/pricing";
import { fingerprint, periodStartsIST } from "../ai/fingerprint";

test("cost: gpt-4.1-mini list price ($0.40 in / $0.10 cached / $1.60 out per 1M)", () => {
  assert.equal(costUsd("gpt-4.1-mini", 1_000_000, 0, 0), 0.4);
  assert.equal(costUsd("gpt-4.1-mini", 0, 0, 1_000_000), 1.6);
  // 1M input of which 600k cached: 400k × 0.40 + 600k × 0.10 = 0.16 + 0.06
  assert.equal(costUsd("gpt-4.1-mini", 1_000_000, 600_000, 0), 0.22);
});

test("cost: a typical written-answer evaluation is a fraction of a cent", () => {
  const c = costUsd("gpt-4.1-mini", 1200, 0, 350);
  assert.ok(c > 0.0008 && c < 0.0012, `got ${c}`);
});

test("cost: cached tokens can never exceed input tokens or go negative", () => {
  assert.equal(costUsd("gpt-4.1-mini", 1000, 5000, 0), costUsd("gpt-4.1-mini", 1000, 1000, 0));
  assert.equal(costUsd("gpt-4.1-mini", -5, -5, -5), 0);
});

test("pricing: dated model ids match their base model; unknown models use the safe high price", () => {
  assert.deepEqual(priceFor("gpt-4.1-mini-2025-04-14"), priceFor("gpt-4.1-mini"));
  assert.equal(priceFor("GPT-4.1-MINI").known, true);
  assert.equal(priceFor("gpt-4.1").price.input, 2.0, "gpt-4.1 must not be priced as gpt-4.1-mini");
  const u = priceFor("some-new-model");
  assert.equal(u.known, false);
  assert.deepEqual(u.price, UNKNOWN_MODEL_PRICE);
});

test("estimateTokens ≈ 4 characters per token", () => {
  assert.equal(estimateTokens("x".repeat(400)), 100);
});

test("fingerprint: same request in any key order / case / spacing → same hash; different request → different", () => {
  const a = fingerprint({ topic: "SQL Joins", difficulty: "EASY", count: 5, role: "r1" });
  const b = fingerprint({ role: "r1", count: 5, difficulty: "easy", topic: "  sql   joins " });
  const c = fingerprint({ role: "r1", count: 6, difficulty: "EASY", topic: "SQL Joins" });
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(fingerprint({ a: 1, b: undefined, c: "" }), fingerprint({ a: 1 }), "empty values are ignored");
});

test("budget periods start at midnight India time", () => {
  // 3 Dec 2026, 21:36 IST = 16:06 UTC
  const { day, month } = periodStartsIST(Date.UTC(2026, 11, 3, 16, 6));
  assert.equal(day.toISOString(), "2026-12-02T18:30:00.000Z"); // 3 Dec 00:00 IST
  assert.equal(month.toISOString(), "2026-11-30T18:30:00.000Z"); // 1 Dec 00:00 IST
  // 1 Jan 2027, 02:00 IST is still 31 Dec in UTC — must count as January in India
  const ny = periodStartsIST(Date.UTC(2026, 11, 31, 20, 30));
  assert.equal(ny.month.toISOString(), "2026-12-31T18:30:00.000Z");
});
