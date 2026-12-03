// End-to-end timer check against a real Postgres whose timezone is NOT UTC (like the VPS).
// Runs only when RUN_DB_TESTS=1 (CI sets it). Never point this at a real database:
// it changes the database timezone and creates/deletes its own test rows.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../db";
import { claimJobs, enqueue } from "../jobs";
import { recordViolation, submitAttempt, sweepExpiredAttempts } from "../attempt-service";

const enabled = process.env.RUN_DB_TESTS === "1";
const tag = `tz-test-${Date.now()}`;
const MIN = 60_000;
let driveId = "";
let assessmentId = "";
let n = 0;

async function makeAttempt(startedMinAgo: number, expiresInMin: number) {
  const now = Date.now();
  const candidate = await prisma.candidate.create({
    data: {
      driveId,
      rollNumber: `${tag}-${++n}`,
      fullName: "Timezone Test",
      email: `${tag}-${n}@example.com`,
      mobile: "9999999999",
      college: "Test College",
      course: "B.Tech",
      graduationYear: 2027,
    },
  });
  return prisma.attempt.create({
    data: {
      candidateId: candidate.id,
      assessmentId,
      assessmentVersion: 1,
      state: "IN_PROGRESS",
      sessionNonce: `${tag}-nonce-${n}`,
      startedAt: new Date(now - startedMinAgo * MIN),
      expiresAt: new Date(now + expiresInMin * MIN),
    },
  });
}

before(async () => {
  if (!enabled) return;
  // Same situation as the VPS: Postgres runs in IST, our columns hold UTC.
  await prisma.$executeRawUnsafe(
    `DO $$ BEGIN EXECUTE format('ALTER DATABASE %I SET timezone TO %L', current_database(), 'Asia/Kolkata'); END $$;`,
  );
  await prisma.$disconnect(); // new connections pick up the new timezone
  const [{ tz }] = await prisma.$queryRawUnsafe<{ tz: string }[]>(`SELECT current_setting('TimeZone') AS tz`);
  assert.notEqual(tz, "UTC", "test database must run in a non-UTC timezone");

  const drive = await prisma.drive.create({ data: { code: tag, name: "TZ test drive", status: "OPEN" } });
  const assessment = await prisma.assessment.create({ data: { title: "TZ test", durationMinutes: 30, status: "PUBLISHED" } });
  driveId = drive.id;
  assessmentId = assessment.id;
});

after(async () => {
  if (!enabled) return;
  await prisma.job.deleteMany({ where: { OR: [{ dedupeKey: { startsWith: "score:" } }, { dedupeKey: { startsWith: tag } }] } });
  await prisma.attempt.deleteMany({ where: { assessmentId } });
  await prisma.candidate.deleteMany({ where: { driveId } });
  await prisma.assessment.deleteMany({ where: { id: assessmentId } });
  await prisma.drive.deleteMany({ where: { id: driveId } });
  await prisma.$executeRawUnsafe(
    `DO $$ BEGIN EXECUTE format('ALTER DATABASE %I RESET timezone', current_database()); END $$;`,
  );
  await prisma.$disconnect();
});

test("a test that just started is NOT auto-submitted by the worker", { skip: !enabled }, async () => {
  const a = await makeAttempt(0, 30);
  await sweepExpiredAttempts();
  const row = await prisma.attempt.findUniqueOrThrow({ where: { id: a.id } });
  assert.equal(row.state, "IN_PROGRESS", "fresh attempt was submitted immediately (timezone bug)");
});

test("the candidate can still act on a running test", { skip: !enabled }, async () => {
  const a = await makeAttempt(1, 29);
  assert.equal(await recordViolation(a.id, a.sessionNonce), 1);
});

test("a test whose time is over IS auto-submitted, with the right time taken", { skip: !enabled }, async () => {
  const a = await makeAttempt(35, -5); // 30-minute test that ended 5 minutes ago
  await sweepExpiredAttempts();
  const row = await prisma.attempt.findUniqueOrThrow({ where: { id: a.id } });
  assert.equal(row.state, "SUBMITTED");
  assert.equal(row.submitReason, "TIMER_SERVER");
  assert.ok(Math.abs((row.timeTakenSec ?? 0) - 30 * 60) <= 2, `timeTakenSec=${row.timeTakenSec}`);
});

test("manual submit records the real submit time and time taken", { skip: !enabled }, async () => {
  const a = await makeAttempt(5, 25);
  assert.equal(await submitAttempt(a.id, a.sessionNonce, "CANDIDATE"), true);
  const row = await prisma.attempt.findUniqueOrThrow({ where: { id: a.id } });
  assert.equal(row.state, "SUBMITTED");
  const drift = Math.abs(row.submittedAt!.getTime() - Date.now());
  assert.ok(drift < 2 * MIN, `submittedAt is off by ${Math.round(drift / MIN)} minutes`);
  assert.ok(Math.abs((row.timeTakenSec ?? 0) - 5 * 60) <= 5, `timeTakenSec=${row.timeTakenSec}, expected ~300`);
  assert.equal(await submitAttempt(a.id, a.sessionNonce, "CANDIDATE"), false, "second submit must be ignored");
});

test("background jobs scheduled for later are not picked up early", { skip: !enabled }, async () => {
  await enqueue("attempt.score", { attemptId: `${tag}-later` }, { dedupeKey: `${tag}-later`, runAt: new Date(Date.now() + 60 * MIN) });
  const claimed = await claimJobs(`${tag}-worker`, 50);
  assert.ok(!claimed.some((j) => (j.payload as { attemptId?: string }).attemptId === `${tag}-later`), "future job ran early");
  // Put back anything else we claimed so nothing is left RUNNING.
  for (const j of claimed) await prisma.job.update({ where: { id: j.id }, data: { status: "QUEUED", lockedAt: null, lockedBy: null } });
});
