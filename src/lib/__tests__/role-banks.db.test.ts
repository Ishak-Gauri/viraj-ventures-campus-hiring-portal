// End-to-end check of the one-time role-bank seed on a real database.
// Runs only when RUN_DB_TESTS=1 (CI). Never point it at a real database.
import { before, test } from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../db";
import { seedDefaultRoleBanksOnce } from "../default-role-banks";

const enabled = process.env.RUN_DB_TESTS === "1";
const ROLES = ["Full-stack Developer", "HR Executive", "QA Engineer", "Sales Executive"];

before(async () => {
  if (!enabled) return;
  await prisma.user.upsert({
    where: { email: "seed-test-admin@example.com" },
    update: { active: true },
    create: { email: "seed-test-admin@example.com", name: "Seed Test Admin", role: "SYSTEM_ADMIN", passwordHash: "x" },
  });
  await prisma.drive.upsert({
    where: { code: "demo-drive" },
    update: {},
    create: { code: "demo-drive", name: "Demo Campus Drive 2027", status: "OPEN" },
  });
});

test("seeds the 4 role banks and attaches them to the demo drive", { skip: !enabled }, async () => {
  await seedDefaultRoleBanksOnce();

  const marker = await prisma.setting.findUnique({ where: { key: "seed.defaultRoleBanks.v1" } });
  assert.equal((marker?.value as { status?: string } | null)?.status, "done", JSON.stringify(marker?.value));

  const roles = await prisma.jobRole.findMany({
    where: { name: { in: ROLES } },
    select: { name: true, _count: { select: { questions: true } } },
    orderBy: { name: "asc" },
  });
  assert.deepEqual(roles.map((r) => r.name), ROLES);
  for (const r of roles) assert.equal(r._count.questions, 30, `${r.name} should have 30 questions`);

  const drive = await prisma.drive.findUniqueOrThrow({
    where: { code: "demo-drive" },
    select: { roles: { select: { title: true, assessment: { select: { status: true, jobRole: { select: { name: true } } } } } } },
  });
  assert.deepEqual(drive.roles.map((r) => r.title).sort(), ROLES);
  for (const r of drive.roles) {
    assert.equal(r.assessment.status, "PUBLISHED", `${r.title} test should be published`);
    assert.equal(r.assessment.jobRole?.name, r.title);
  }
});

test("running again adds nothing (no duplicate roles, questions or tests)", { skip: !enabled }, async () => {
  const before = { q: await prisma.question.count(), a: await prisma.assessment.count(), dr: await prisma.driveRole.count() };
  await seedDefaultRoleBanksOnce();
  assert.deepEqual({ q: await prisma.question.count(), a: await prisma.assessment.count(), dr: await prisma.driveRole.count() }, before);
});
