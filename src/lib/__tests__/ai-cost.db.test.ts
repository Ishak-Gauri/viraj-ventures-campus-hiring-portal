// End-to-end AI cost controls against a real database and a FAKE OpenAI / Cloudflare AI Gateway
// (a local HTTP server) — no real API key, no money spent. Runs only when RUN_DB_TESTS=1 (CI).
import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import type { QuestionSnapshot } from "../types";

const enabled = process.env.RUN_DB_TESTS === "1";

type Mode = "ok" | "fail" | "unauthorized";
let mode: Mode = "ok";
const requests: { headers: http.IncomingHttpHeaders; body: string; url: string }[] = [];
let server: http.Server;

// Loaded after the fake gateway is up (env is read once, on first use).
let prisma: typeof import("../db").prisma;
let usage: typeof import("../ai/usage");
let evaluateSubjective: typeof import("../ai/evaluate-answer").evaluateSubjective;
let generateBatch: typeof import("../ai/generate-batch").generateBatch;
let settingsMod: typeof import("../settings");
let costUsd: typeof import("../ai/pricing").costUsd;

const EVAL_JSON = {
  criteria: [{ criterion: "Correctness and completeness versus the expected answer", score: 3, comment: "Mostly correct." }],
  totalScore: 3,
  rationale: "Covers the main points.",
  strengths: ["clear"],
  missingConcepts: [],
  confidence: 0.95,
  flags: [],
};

const snap: QuestionSnapshot = {
  questionId: "q-test",
  version: 1,
  type: "SUBJECTIVE",
  stem: "Explain what an index does in a database.",
  options: [],
  correctOptionIds: [],
  marks: 5,
  negativeMarks: 0,
  maxWords: 200,
  expectedAnswer: "Speeds up reads, costs writes and storage.",
  rubric: null,
  difficulty: "MEDIUM",
  topic: "Databases",
  sectionId: "s-test",
  sectionTitle: "Written",
};

async function setBudget(daily: number, monthly = 0, aiEvalMode: "AI" | "HYBRID" | "KEYWORD" = "AI") {
  const s = await settingsMod.getSettings();
  await settingsMod.saveSettings({ ...s, aiDailyBudgetUsd: daily, aiMonthlyBudgetUsd: monthly, aiReviewSamplePercent: 0, aiEvalMode, aiEvaluationEnabled: true }, "test");
}

before(async () => {
  if (!enabled) return;
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      requests.push({ headers: req.headers, body, url: req.url ?? "" });
      if (mode === "unauthorized") {
        res.writeHead(401, { "content-type": "application/json" });
        return res.end(JSON.stringify({ error: { message: "Incorrect API key provided: sk-test-not-real", type: "invalid_request_error", code: "invalid_api_key" } }));
      }
      if (mode === "fail") {
        res.writeHead(500, { "content-type": "application/json" });
        return res.end(JSON.stringify({ error: { message: "upstream down" } }));
      }
      res.writeHead(200, { "content-type": "application/json", "cf-aig-cache-status": "MISS" });
      res.end(
        JSON.stringify({
          id: "chatcmpl-test",
          object: "chat.completion",
          created: 1,
          model: "gpt-4.1-mini-2025-04-14",
          choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(EVAL_JSON), refusal: null } }],
          usage: { prompt_tokens: 1000, completion_tokens: 200, total_tokens: 1200, prompt_tokens_details: { cached_tokens: 400 } },
        }),
      );
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const port = (server.address() as AddressInfo).port;
  process.env.OPENAI_API_KEY = "sk-test-not-real";
  process.env.AI_GATEWAY_URL = `http://127.0.0.1:${port}/v1/acct/gw/openai`;
  process.env.CF_AIG_TOKEN = "cf-test-token";
  process.env.OPENAI_MAX_RETRIES = "0";

  ({ prisma } = await import("../db"));
  usage = await import("../ai/usage");
  ({ evaluateSubjective } = await import("../ai/evaluate-answer"));
  ({ generateBatch } = await import("../ai/generate-batch"));
  settingsMod = await import("../settings");
  ({ costUsd } = await import("../ai/pricing"));
});

beforeEach(async () => {
  if (!enabled) return;
  mode = "ok";
  requests.length = 0;
  await prisma.aiUsage.deleteMany({});
  await setBudget(0, 0);
});

after(async () => {
  if (!enabled) return;
  await prisma.aiUsage.deleteMany({});
  await setBudget(0, 0);
  await prisma.$disconnect();
  server.close();
});

test("evaluation goes through the gateway with privacy/no-cache headers and records real tokens + cost", { skip: !enabled }, async () => {
  const r = await evaluateSubjective(snap, "An index is a data structure that makes lookups faster but slows down inserts.");
  assert.equal(r.score, 3);

  assert.equal(requests.length, 1);
  const h = requests[0].headers;
  assert.match(requests[0].url, /\/v1\/acct\/gw\/openai\/chat\/completions$/);
  assert.equal(h["authorization"], "Bearer sk-test-not-real");
  assert.equal(h["cf-aig-authorization"], "Bearer cf-test-token");
  assert.equal(h["cf-aig-skip-cache"], "true", "evaluations must never be served from a shared cache");
  assert.equal(h["cf-aig-collect-log-payload"], "false", "candidate answers must not be stored in gateway logs");

  const rows = await prisma.aiUsage.findMany();
  assert.equal(rows.length, 1);
  const u = rows[0];
  assert.equal(u.status, "OK");
  assert.equal(u.operation, "ANSWER_EVALUATION");
  assert.equal(u.inputTokens, 1000);
  assert.equal(u.cachedInputTokens, 400);
  assert.equal(u.outputTokens, 200);
  assert.equal(u.gatewayCache, "MISS");
  assert.equal(u.costUsd, costUsd("gpt-4.1-mini", 1000, 400, 200));
  assert.ok(u.costUsd > 0);
});

test("blank answer: scored 0 with no AI call, recorded as an avoided call", { skip: !enabled }, async () => {
  const r = await evaluateSubjective(snap, "   ");
  assert.equal(r.score, 0);
  assert.equal(requests.length, 0);
  const rows = await prisma.aiUsage.findMany();
  assert.deepEqual(rows.map((x) => x.status), ["SKIPPED"]);
});

test("provider failure is recorded as ERROR at zero cost and the error is raised", { skip: !enabled }, async () => {
  mode = "fail";
  await assert.rejects(evaluateSubjective(snap, "Some answer text here."));
  const rows = await prisma.aiUsage.findMany();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "ERROR");
  assert.equal(rows[0].costUsd, 0);
});

test("daily budget: a call that would exceed it is blocked before reaching OpenAI", { skip: !enabled }, async () => {
  await setBudget(0.000001);
  await assert.rejects(evaluateSubjective(snap, "Some answer text here."), (e: unknown) => e instanceof usage.AiLimitError && e.code === "BUDGET");
  assert.equal(requests.length, 0, "no request may reach the provider");
  const rows = await prisma.aiUsage.findMany();
  assert.deepEqual(rows.map((x) => x.status), ["BLOCKED_BUDGET"]);
});

test("20 parallel calls can never overshoot the budget (atomic reservation)", { skip: !enabled }, async () => {
  await setBudget(1.0);
  const results = await Promise.allSettled(
    Array.from({ length: 20 }, () => usage.reserveAiCall({ operation: "ANSWER_EVALUATION", model: "gpt-4.1-mini", estimatedCostUsd: 0.3 })),
  );
  const ok = results.filter((r) => r.status === "fulfilled").length;
  assert.equal(ok, 3, "only floor(1.0 / 0.3) = 3 reservations fit in a $1 budget");
  assert.equal(await prisma.aiUsage.count({ where: { status: "RESERVED" } }), 3);
  assert.equal(await prisma.aiUsage.count({ where: { status: "BLOCKED_BUDGET" } }), 17);
});

test("the same generation request cannot run twice at once (fingerprint lock)", { skip: !enabled }, async () => {
  const fp = usage.fingerprint({ topic: "SQL", count: 5 });
  const first = await usage.reserveAiCall({ operation: "QUESTION_GENERATION", model: "gpt-4.1-mini", estimatedCostUsd: 0.001, fingerprint: fp });
  await assert.rejects(
    usage.reserveAiCall({ operation: "QUESTION_GENERATION", model: "gpt-4.1-mini", estimatedCostUsd: 0.001, fingerprint: fp }),
    (e: unknown) => e instanceof usage.AiLimitError && e.code === "DUPLICATE",
  );
  await usage.finishAiCall(first, { ok: true, model: "gpt-4.1-mini", inputTokens: 10, outputTokens: 10 });
  const again = await usage.reserveAiCall({ operation: "QUESTION_GENERATION", model: "gpt-4.1-mini", estimatedCostUsd: 0.001, fingerprint: fp });
  assert.ok(again.id, "after the first one finished, the same request is allowed again");
});

test("HYBRID: an off-topic answer is marked by keywords with no AI call", { skip: !enabled }, async () => {
  await setBudget(0, 0, "HYBRID");
  const r = await evaluateSubjective(snap, "Cricket is a popular sport played with a bat and a ball.");
  assert.equal(r.score, 0);
  assert.equal(r.model, "rule:keyword");
  assert.equal(requests.length, 0, "clear case must not reach OpenAI");
  assert.deepEqual((await prisma.aiUsage.findMany()).map((x) => x.status), ["SKIPPED"]);
});

test("HYBRID: a wrong/revoked OpenAI key falls back to keyword marks and asks for human review", { skip: !enabled }, async () => {
  await setBudget(0, 0, "HYBRID");
  mode = "unauthorized";
  const r = await evaluateSubjective(snap, "An index helps the database find rows faster when reading data.");
  assert.equal(requests.length, 1, "the unclear answer was sent to the AI");
  assert.equal(r.model, "rule:keyword");
  assert.equal(r.needsReview, true);
  assert.ok(r.flags.includes("AI_UNAVAILABLE"));
  assert.match(r.rationale, /API key is wrong or has been revoked/);
  assert.ok(!/sk-test-not-real/.test(r.rationale), "the key must never appear in messages");
});

test("KEYWORD mode never calls the AI", { skip: !enabled }, async () => {
  await setBudget(0, 0, "KEYWORD");
  const r = await evaluateSubjective(snap, "An index speeds up reads but makes writes slower and uses more storage.");
  assert.ok(r.score > 0);
  assert.equal(requests.length, 0);
});

test("section fill reuses approved bank questions first and makes no AI call when the bank has enough", { skip: !enabled }, async () => {
  const tag = `bank-test-${Date.now()}`;
  const role = await prisma.jobRole.create({ data: { name: tag } });
  const assessment = await prisma.assessment.create({ data: { title: tag, durationMinutes: 30, status: "DRAFT", jobRoleId: role.id } });
  const section = await prisma.section.create({ data: { assessmentId: assessment.id, title: "SQL", questionCount: 2 } });
  for (let i = 0; i < 3; i++)
    await prisma.question.create({
      data: {
        jobRoleId: role.id,
        type: "SINGLE_CHOICE",
        stem: `${tag} question ${i}`,
        options: [{ id: "a", text: "A" }, { id: "b", text: "B" }],
        correctOptionIds: ["a"],
        marks: 1,
        difficulty: "EASY",
        topic: "SQL",
        subject: "Databases",
        status: "APPROVED",
      },
    });

  const r = await generateBatch(
    { subject: "Databases", jobRoleId: role.id, jobRole: role.name, topic: "sql", type: "SINGLE_CHOICE", marks: 1, context: "", language: "English" },
    [{ difficulty: "EASY", count: 2 }],
    "test",
    { sectionId: section.id },
  );
  assert.equal(r.reused, 2);
  assert.equal(r.created.length, 0);
  assert.equal(requests.length, 0, "no AI call when the bank already has enough questions");
  assert.equal(await prisma.sectionQuestion.count({ where: { sectionId: section.id } }), 2);
  assert.equal(await prisma.aiUsage.count({ where: { status: "SKIPPED", operation: "QUESTION_GENERATION" } }), 1);

  await prisma.assessment.delete({ where: { id: assessment.id } });
  await prisma.question.deleteMany({ where: { jobRoleId: role.id } });
  await prisma.jobRole.delete({ where: { id: role.id } });
});
