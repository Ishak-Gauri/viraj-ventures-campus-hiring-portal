// Closing the test page and opening it again counts as leaving the test (per the drive's rule).
// Runs only when RUN_DB_TESTS=1 (CI). Never point it at a real database.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../db";
import { checkReturnAfterClose } from "../proctor-rule";

const enabled = process.env.RUN_DB_TESTS === "1";
const tag = `leave-test-${Date.now()}`;
let driveId = "";
let assessmentId = "";
let n = 0;

async function attempt(lastSeenSecAgo: number) {
  const cand = await prisma.candidate.create({
    data: { driveId, rollNumber: `${tag}-${++n}`, fullName: "Leave Test", email: `${tag}-${n}@example.com`, mobile: "9876543210", college: "Test College", course: "B.Tech", graduationYear: 2027 },
  });
  const a = await prisma.attempt.create({
    data: {
      candidateId: cand.id,
      assessmentId,
      assessmentVersion: 1,
      state: "IN_PROGRESS",
      sessionNonce: `${tag}-nonce-${n}`,
      startedAt: new Date(Date.now() - 10 * 60_000),
      expiresAt: new Date(Date.now() + 30 * 60_000),
      lastSeenAt: new Date(Date.now() - lastSeenSecAgo * 1000),
    },
  });
  return { aid: a.id, nonce: a.sessionNonce, sub: cand.id };
}

const setRule = (tabSwitchPolicy: string | null, tabSwitchWarnings: number | null = null) =>
  prisma.drive.update({ where: { id: driveId }, data: { tabSwitchPolicy, tabSwitchWarnings } });

before(async () => {
  if (!enabled) return;
  driveId = (await prisma.drive.create({ data: { code: tag, name: "Leave test drive", status: "OPEN" } })).id;
  assessmentId = (await prisma.assessment.create({ data: { title: tag, durationMinutes: 40, status: "PUBLISHED" } })).id;
});

after(async () => {
  if (!enabled) return;
  await prisma.auditLog.deleteMany({ where: { action: { in: ["proctor.tab_switch", "attempt.submitted"] } } });
  await prisma.attempt.deleteMany({ where: { assessmentId } });
  await prisma.candidate.deleteMany({ where: { driveId } });
  await prisma.assessment.deleteMany({ where: { id: assessmentId } });
  await prisma.drive.deleteMany({ where: { id: driveId } });
  await prisma.$disconnect();
});

test("strict drive: test closed for 2 minutes and opened again → submitted", { skip: !enabled }, async () => {
  await setRule("SUBMIT");
  const c = await attempt(120);
  const r = await checkReturnAfterClose(c);
  assert.equal(r?.action, "SUBMITTED");
  const row = await prisma.attempt.findUniqueOrThrow({ where: { id: c.aid } });
  assert.equal(row.state, "SUBMITTED");
  assert.equal(row.submitReason, "TAB_SWITCH");
});

test("a quick refresh (page gone a few seconds) is not counted", { skip: !enabled }, async () => {
  await setRule("SUBMIT");
  const c = await attempt(5);
  assert.equal(await checkReturnAfterClose(c), null);
  assert.equal((await prisma.attempt.findUniqueOrThrow({ where: { id: c.aid } })).state, "IN_PROGRESS");
});

test("warn-first drive: first close gives a warning, closing again submits", { skip: !enabled }, async () => {
  await setRule("WARN", 1);
  const c = await attempt(120);
  const first = await checkReturnAfterClose(c);
  assert.equal(first?.action, "WARN");
  assert.equal(first?.count, 1);
  // page open again now (lastSeenAt was just refreshed) → no new count
  assert.equal(await checkReturnAfterClose(c), null);
  // Real timeline: the first close was earlier; after it the page kept sending heartbeats.
  await prisma.auditLog.updateMany({ where: { targetId: c.aid }, data: { createdAt: new Date(Date.now() - 300_000) } });
  await prisma.attempt.update({ where: { id: c.aid }, data: { lastSeenAt: new Date(Date.now() - 120_000) } });
  const second = await checkReturnAfterClose(c);
  assert.equal(second?.action, "SUBMITTED");
});

test("an absence already counted as a tab switch is not counted twice", { skip: !enabled }, async () => {
  await setRule("WARN", 2);
  const c = await attempt(120);
  await prisma.auditLog.create({ data: { actorType: "CANDIDATE", actorId: c.sub, action: "proctor.tab_switch", targetType: "Attempt", targetId: c.aid, metadata: { count: 1 } } });
  assert.equal(await checkReturnAfterClose(c), null);
});

test("drive with tab watching off ignores a closed test", { skip: !enabled }, async () => {
  await setRule("OFF");
  const c = await attempt(300);
  assert.equal(await checkReturnAfterClose(c), null);
  await setRule(null);
});
