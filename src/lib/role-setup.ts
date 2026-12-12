// One-click role setup: build + publish an assessment from a role's question bank
// and attach role(s) to a drive. Used by the drive pages.
import { Prisma, type Question } from "@prisma/client";
import { prisma } from "./db";
import { audit } from "./audit";
import { validateForPublish } from "./assessment-validate";
import { invalidateBlueprint } from "./blueprint";
import type { RubricCriterion } from "./types";
import {
  MIN_TOTAL,
  SECTION_TITLES,
  countsFromSnapshot,
  sameCounts,
  totalOf,
  type SectionCounts,
} from "./role-test-counts";

const LIVE = ["PUBLISHED", "ACTIVE"] as const;
const APTITUDE = new Set([
  "aptitude",
  "reasoning",
  "quantitative aptitude",
  "logical reasoning",
]);
/** Tests made for a drive with its own question counts start their description with this text. */
const CUSTOM_PREFIX = "Custom-size test";

function validQuestion(q: Question) {
  if (q.flags.length) return false;
  if (q.type === "SUBJECTIVE") {
    const rubric = (q.rubric as unknown as RubricCriterion[] | null) ?? [];
    if (!rubric.length) return !!q.expectedAnswer;
    return (
      Math.abs(
        rubric.reduce((x, r) => x + Number(r.maxMarks || 0), 0) - q.marks,
      ) < 0.001
    );
  }
  const opts = (q.options as unknown as { id: string }[] | null) ?? [];
  return (
    opts.length >= 2 &&
    q.correctOptionIds.length > 0 &&
    q.correctOptionIds.every((c) => opts.some((o) => o.id === c))
  );
}

/** Largest group of questions sharing the same marks (random selection needs uniform marks). */
function biggestByMarks(qs: Question[]) {
  const groups = new Map<number, Question[]>();
  for (const q of qs) {
    const g = groups.get(q.marks);
    if (g) g.push(q);
    else groups.set(q.marks, [q]);
  }
  return [...groups.values()].sort((a, b) => b.length - a.length)[0] ?? [];
}

/** The usable questions of a bank, grouped into the three parts of a test. */
function splitPools(bank: Question[]) {
  const valid = bank.filter(validQuestion);
  const objective = valid.filter((q) => q.type !== "SUBJECTIVE");
  const isApt = (q: Question) =>
    APTITUDE.has((q.subject ?? "").trim().toLowerCase());
  return {
    core: biggestByMarks(objective.filter((q) => !isApt(q))),
    aptitude: biggestByMarks(objective.filter(isApt)),
    written: biggestByMarks(valid.filter((q) => q.type === "SUBJECTIVE")),
  };
}

/** How many usable questions each role's bank has for every part of a test (the maximum the admin can ask for). */
export async function bankPools(
  jobRoleIds: string[],
): Promise<Record<string, SectionCounts>> {
  const out: Record<string, SectionCounts> = {};
  for (const id of jobRoleIds) out[id] = { core: 0, aptitude: 0, written: 0 };
  if (!jobRoleIds.length) return out;
  // Only the fields the pool check needs (not the question text), so 10,000-question banks stay light.
  const qs = (await prisma.question.findMany({
    where: { jobRoleId: { in: jobRoleIds }, status: "APPROVED" },
    select: {
      jobRoleId: true,
      type: true,
      flags: true,
      rubric: true,
      expectedAnswer: true,
      marks: true,
      options: true,
      correctOptionIds: true,
      subject: true,
    },
  })) as unknown as Question[];
  const byRole = new Map<string, Question[]>();
  for (const q of qs) {
    if (!q.jobRoleId) continue;
    const list = byRole.get(q.jobRoleId);
    if (list) list.push(q);
    else byRole.set(q.jobRoleId, [q]);
  }
  for (const [id, list] of byRole) {
    const p = splitPools(list);
    out[id] = {
      core: p.core.length,
      aptitude: p.aptitude.length,
      written: p.written.length,
    };
  }
  return out;
}

export interface RoleTestOptions {
  durationMinutes?: number;
  /** Questions every candidate gets from each part. Set by the admin on the drive form. */
  coreQuestions?: number;
  aptitudeQuestions?: number;
  writtenQuestions?: number;
}

/**
 * The test a role should use in a drive.
 * - No counts given: the role's latest standard live test, or a new standard one (20 + 5 + 1) from the bank.
 * - Counts given (the admin's choice): the standard test if it already has exactly those counts; otherwise a
 *   separate "(N questions: a+b+c)" test with those counts (reused if it already exists). The standard test
 *   is never changed. Questions are always picked at random from the bank for every candidate.
 */
export async function ensureRoleAssessment(
  jobRoleId: string,
  userId: string,
  opts: RoleTestOptions = {},
) {
  const role = await prisma.jobRole.findUniqueOrThrow({
    where: { id: jobRoleId },
  });
  const explicit =
    opts.coreQuestions !== undefined ||
    opts.aptitudeQuestions !== undefined ||
    opts.writtenQuestions !== undefined;

  // The role's standard test (tests made for single drives with their own counts are not "the" standard test).
  const standard = await prisma.assessment.findFirst({
    where: {
      jobRoleId,
      status: { in: [...LIVE] },
      OR: [
        { description: null },
        { NOT: { description: { startsWith: CUSTOM_PREFIX } } },
      ],
    },
    orderBy: [{ publishedAt: "desc" }, { version: "desc" }],
    select: { id: true, title: true, publishedSnapshot: true },
  });
  if (standard && !explicit)
    return { id: standard.id, title: standard.title, created: false };

  const pools = splitPools(
    await prisma.question.findMany({
      where: { jobRoleId, status: "APPROVED" },
    }),
  );
  const poolLen: SectionCounts = {
    core: pools.core.length,
    aptitude: pools.aptitude.length,
    written: pools.written.length,
  };
  if (poolLen.core < 5)
    throw new Error(
      `"${role.name}" bank needs at least 5 approved role questions (has ${poolLen.core}). Add or approve questions first.`,
    );

  // How many questions from each part: the admin's numbers, or the default 20 + 5 + 1 (limited by what the bank has).
  const want: SectionCounts = explicit
    ? {
        core: Math.round(opts.coreQuestions ?? 20),
        aptitude: Math.round(opts.aptitudeQuestions ?? 5),
        written: Math.round(opts.writtenQuestions ?? 1),
      }
    : {
        core: Math.min(20, poolLen.core),
        aptitude: Math.min(5, poolLen.aptitude),
        written: Math.min(1, poolLen.written),
      };
  for (const k of ["core", "aptitude", "written"] as const) {
    if (want[k] < 0)
      throw new Error(`${role.name}: question counts cannot be negative.`);
    if (want[k] > poolLen[k])
      throw new Error(
        `${role.name}: the bank has only ${poolLen[k]} usable "${SECTION_TITLES[k]}" question(s), but ${want[k]} were asked for.`,
      );
  }
  if (want.core < 1)
    throw new Error(
      `${role.name}: "${SECTION_TITLES.core}" needs at least 1 question.`,
    );
  if (totalOf(want) < MIN_TOTAL)
    throw new Error(
      `${role.name}: a test needs at least ${MIN_TOTAL} questions in total.`,
    );

  const total = totalOf(want);
  let custom = false;
  let customTitle = "";
  if (standard) {
    const have = countsFromSnapshot(standard.publishedSnapshot);
    if (have && sameCounts(have, want))
      return { id: standard.id, title: standard.title, created: false };
    custom = true;
    customTitle = `${role.name} Assessment (${total} questions: ${want.core}+${want.aptitude}+${want.written})`;
    const same = await prisma.assessment.findFirst({
      where: { jobRoleId, status: { in: [...LIVE] }, title: customTitle },
      select: { id: true, title: true },
    });
    if (same) return { ...same, created: false };
  }

  const plan = [
    {
      title: SECTION_TITLES.core,
      description: `${role.name} concepts and practical knowledge`,
      pool: pools.core,
      count: want.core,
    },
    {
      title: SECTION_TITLES.aptitude,
      description: "Quantitative aptitude and logical reasoning",
      pool: pools.aptitude,
      count: want.aptitude,
    },
    {
      title: SECTION_TITLES.written,
      description: "Short written response, evaluated against a rubric",
      pool: pools.written,
      count: want.written,
    },
  ].filter((s) => s.count > 0);

  const duration =
    opts.durationMinutes ??
    Math.max(
      20,
      Math.min(90, Math.round(total * 1.5 + (want.written > 0 ? 10 : 0))),
    );
  const check = validateForPublish({
    jobRoleId,
    durationMinutes: duration,
    passPercentage: 60,
    conditionalPercentage: 50,
    sections: plan.map((s) => ({
      title: s.title,
      questionCount: s.count,
      difficultyMix: null,
      pool: s.pool,
    })),
  });
  if (!check.ok)
    throw new Error(
      `Cannot build the ${role.name} test: ${check.errors.slice(0, 3).join(" ")}`,
    );

  const assessment = await prisma.$transaction(async (tx) => {
    const a = await tx.assessment.create({
      data: {
        title: custom ? customTitle : `${role.name} Assessment`,
        jobRoleId,
        description: custom
          ? `${CUSTOM_PREFIX}: ${total} questions per candidate (${want.core} role knowledge, ${want.aptitude} aptitude, ${want.written} written), picked at random from the ${role.name} question bank.`
          : `Standard campus test for ${role.name}, built from the ${role.name} question bank.`,
        instructions:
          "Read each question carefully. Objective questions have one or more correct options as stated. Answer the written question in your own words. Do not switch tabs or leave the test window.",
        durationMinutes: duration,
        passPercentage: 60,
        conditionalPercentage: 50,
        negativeMarking: false,
        shuffleQuestions: true,
        shuffleOptions: true,
        status: "DRAFT",
        createdById: userId,
      },
    });
    const sections = [];
    for (const [i, s] of plan.entries()) {
      const sec = await tx.section.create({
        data: {
          assessmentId: a.id,
          title: s.title,
          description: s.description,
          order: i,
          questionCount: s.count,
          weightage: 1,
        },
      });
      await tx.sectionQuestion.createMany({
        data: s.pool.map((q) => ({ sectionId: sec.id, questionId: q.id })),
        skipDuplicates: true,
      });
      sections.push({ sec, s });
    }
    const types = [...new Set(plan.flatMap((s) => s.pool.map((q) => q.type)))];
    await tx.assessment.update({
      where: { id: a.id },
      data: {
        status: "PUBLISHED",
        publishedAt: new Date(),
        publishedSnapshot: {
          version: 1,
          totalMarks: check.totalMarks,
          totalQuestions: check.totalQuestions,
          questionTypes: types,
          sections: sections.map(({ sec, s }) => ({
            id: sec.id,
            title: sec.title,
            questionCount: sec.questionCount,
            weightage: sec.weightage,
            minPercentage: sec.minPercentage,
            difficultyMix: null,
            poolQuestionIds: s.pool.map((q) => q.id),
          })),
          publishedById: userId,
          publishedAt: new Date().toISOString(),
        } as Prisma.InputJsonValue,
      },
    });
    await tx.question.updateMany({
      where: { id: { in: plan.flatMap((s) => s.pool.map((q) => q.id)) } },
      data: { usageCount: { increment: 1 } },
    });
    return a;
  });
  invalidateBlueprint(assessment.id);
  await audit(
    { type: "STAFF", id: userId },
    "assessment.auto_built",
    { type: "Assessment", id: assessment.id },
    {
      role: role.name,
      custom,
      sections: plan.map((s) => `${s.title}: ${s.count} of ${s.pool.length}`),
      totalMarks: check.totalMarks,
    },
  );
  return { id: assessment.id, title: assessment.title, created: true };
}

export interface AddRolesResult {
  added: string[];
  skipped: string[];
  builtTests: string[];
  errors: string[];
}

/**
 * Attach job roles (from the role banks) to a drive, each with its role's test.
 * `perRole` gives each role the admin's question counts, e.g. { [roleId]: { coreQuestions: 15, aptitudeQuestions: 4, writtenQuestions: 1 } }.
 */
export async function addJobRolesToDrive(
  driveId: string,
  jobRoleIds: string[],
  userId: string,
  opts: RoleTestOptions = {},
  perRole: Record<string, RoleTestOptions> = {},
  /** Work experience rule per job role id (both null = use the drive's rule). */
  experience: Record<string, { min: number | null; max: number | null }> = {},
): Promise<AddRolesResult> {
  const out: AddRolesResult = {
    added: [],
    skipped: [],
    builtTests: [],
    errors: [],
  };
  const drive = await prisma.drive.findUniqueOrThrow({
    where: { id: driveId },
    select: { roles: { select: { title: true } } },
  });
  const have = new Set(drive.roles.map((r) => r.title.trim().toLowerCase()));
  let order = drive.roles.length;
  const roles = await prisma.jobRole.findMany({
    where: { id: { in: jobRoleIds } },
    orderBy: { name: "asc" },
  });
  for (const role of roles) {
    if (have.has(role.name.toLowerCase())) {
      out.skipped.push(role.name);
      continue;
    }
    try {
      const a = await ensureRoleAssessment(role.id, userId, {
        ...opts,
        ...(perRole[role.id] ?? {}),
      });
      if (!a.created && opts.durationMinutes) {
        await prisma.assessment.update({
          where: { id: a.id },
          data: { durationMinutes: opts.durationMinutes },
        });
        invalidateBlueprint(a.id);
      }
      if (a.created) out.builtTests.push(a.title);
      await prisma.driveRole.create({
        data: {
          driveId,
          title: role.name,
          description: role.description?.slice(0, 300) || null,
          assessmentId: a.id,
          minExperienceYears: experience[role.id]?.min ?? null,
          maxExperienceYears: experience[role.id]?.max ?? null,
          order: order++,
        },
      });
      await audit(
        { type: "STAFF", id: userId },
        "drive.role_added",
        { type: "Drive", id: driveId },
        { title: role.name, assessmentId: a.id },
      );
      out.added.push(role.name);
    } catch (err) {
      out.errors.push(
        `${role.name}: ${err instanceof Error ? err.message : "failed"}`,
      );
    }
  }
  return out;
}
