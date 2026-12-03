// One-click role setup: build + publish a standard assessment from a role's question bank
// and attach role(s) to a drive. Used by the drive page and scripts/setup-drive-roles.ts.
import { Prisma, type Question } from "@prisma/client";
import { prisma } from "./db";
import { audit } from "./audit";
import { validateForPublish } from "./assessment-validate";
import { invalidateBlueprint } from "./blueprint";
import type { RubricCriterion } from "./types";

const LIVE = ["PUBLISHED", "ACTIVE"] as const;
const APTITUDE = new Set(["aptitude", "reasoning", "quantitative aptitude", "logical reasoning"]);

function validQuestion(q: Question) {
  if (q.flags.length) return false;
  if (q.type === "SUBJECTIVE") {
    const rubric = (q.rubric as unknown as RubricCriterion[] | null) ?? [];
    if (!rubric.length) return !!q.expectedAnswer;
    return Math.abs(rubric.reduce((x, r) => x + Number(r.maxMarks || 0), 0) - q.marks) < 0.001;
  }
  const opts = (q.options as unknown as { id: string }[] | null) ?? [];
  return opts.length >= 2 && q.correctOptionIds.length > 0 && q.correctOptionIds.every((c) => opts.some((o) => o.id === c));
}

/** Largest group of questions sharing the same marks (random selection needs uniform marks). */
function biggestByMarks(qs: Question[]) {
  const groups = new Map<number, Question[]>();
  for (const q of qs) groups.set(q.marks, [...(groups.get(q.marks) ?? []), q]);
  return [...groups.values()].sort((a, b) => b.length - a.length)[0] ?? [];
}

export interface RoleTestOptions {
  durationMinutes?: number;
  coreQuestions?: number;
  aptitudeQuestions?: number;
  writtenQuestions?: number;
}

/** Latest live assessment for the role, or create + publish a standard one from its bank. */
export async function ensureRoleAssessment(jobRoleId: string, userId: string, opts: RoleTestOptions = {}) {
  const existing = await prisma.assessment.findFirst({
    where: { jobRoleId, status: { in: [...LIVE] } },
    orderBy: [{ publishedAt: "desc" }, { version: "desc" }],
    select: { id: true, title: true },
  });
  if (existing) return { ...existing, created: false };

  const role = await prisma.jobRole.findUniqueOrThrow({ where: { id: jobRoleId } });
  const bank = (await prisma.question.findMany({ where: { jobRoleId, status: "APPROVED" } })).filter(validQuestion);
  const objective = bank.filter((q) => q.type !== "SUBJECTIVE");
  const isApt = (q: Question) => APTITUDE.has((q.subject ?? "").trim().toLowerCase());
  const core = biggestByMarks(objective.filter((q) => !isApt(q)));
  const apt = biggestByMarks(objective.filter(isApt));
  const written = biggestByMarks(bank.filter((q) => q.type === "SUBJECTIVE"));

  const plan = [
    { title: "Role knowledge", description: `${role.name} concepts and practical knowledge`, pool: core, count: Math.min(opts.coreQuestions ?? 20, core.length) },
    { title: "Aptitude & reasoning", description: "Quantitative aptitude and logical reasoning", pool: apt, count: Math.min(opts.aptitudeQuestions ?? 5, apt.length) },
    { title: "Written answer", description: "Short written response, evaluated against a rubric", pool: written, count: Math.min(opts.writtenQuestions ?? 1, written.length) },
  ].filter((s) => s.count > 0);

  if (!plan.length || plan[0].pool !== core || core.length < 5)
    throw new Error(`"${role.name}" bank needs at least 5 approved role questions (has ${core.length}). Add or approve questions first.`);

  const totalQ = plan.reduce((a, s) => a + s.count, 0);
  const duration = opts.durationMinutes ?? Math.max(20, Math.min(90, Math.round(totalQ * 1.5 + (plan.some((s) => s.title === "Written answer") ? 10 : 0))));
  const check = validateForPublish({
    jobRoleId,
    durationMinutes: duration,
    passPercentage: 60,
    conditionalPercentage: 50,
    sections: plan.map((s) => ({ title: s.title, questionCount: s.count, difficultyMix: null, pool: s.pool })),
  });
  if (!check.ok) throw new Error(`Cannot build the ${role.name} test: ${check.errors.slice(0, 3).join(" ")}`);

  const assessment = await prisma.$transaction(async (tx) => {
    const a = await tx.assessment.create({
      data: {
        title: `${role.name} Assessment`,
        jobRoleId,
        description: `Standard campus test for ${role.name}, built from the ${role.name} question bank.`,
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
        data: { assessmentId: a.id, title: s.title, description: s.description, order: i, questionCount: s.count, weightage: 1 },
      });
      await tx.sectionQuestion.createMany({ data: s.pool.map((q) => ({ sectionId: sec.id, questionId: q.id })), skipDuplicates: true });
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
    await tx.question.updateMany({ where: { id: { in: plan.flatMap((s) => s.pool.map((q) => q.id)) } }, data: { usageCount: { increment: 1 } } });
    return a;
  });
  invalidateBlueprint(assessment.id);
  await audit({ type: "STAFF", id: userId }, "assessment.auto_built", { type: "Assessment", id: assessment.id }, {
    role: role.name,
    sections: plan.map((s) => `${s.title}: ${s.count} of ${s.pool.length}`),
    totalMarks: check.totalMarks,
  });
  return { id: assessment.id, title: assessment.title, created: true };
}

export interface AddRolesResult {
  added: string[];
  skipped: string[];
  builtTests: string[];
  errors: string[];
}

/** Attach job roles (from the role banks) to a drive, each with its role's live assessment. */
export async function addJobRolesToDrive(driveId: string, jobRoleIds: string[], userId: string, opts: RoleTestOptions = {}): Promise<AddRolesResult> {
  const out: AddRolesResult = { added: [], skipped: [], builtTests: [], errors: [] };
  const drive = await prisma.drive.findUniqueOrThrow({ where: { id: driveId }, select: { roles: { select: { title: true } } } });
  const have = new Set(drive.roles.map((r) => r.title.trim().toLowerCase()));
  let order = drive.roles.length;
  const roles = await prisma.jobRole.findMany({ where: { id: { in: jobRoleIds } }, orderBy: { name: "asc" } });
  for (const role of roles) {
    if (have.has(role.name.toLowerCase())) {
      out.skipped.push(role.name);
      continue;
    }
    try {
      const a = await ensureRoleAssessment(role.id, userId, opts);
      if (!a.created && opts.durationMinutes) {
        await prisma.assessment.update({ where: { id: a.id }, data: { durationMinutes: opts.durationMinutes } });
        invalidateBlueprint(a.id);
      }
      if (a.created) out.builtTests.push(a.title);
      await prisma.driveRole.create({
        data: { driveId, title: role.name, description: role.description?.slice(0, 300) || null, assessmentId: a.id, order: order++ },
      });
      await audit({ type: "STAFF", id: userId }, "drive.role_added", { type: "Drive", id: driveId }, { title: role.name, assessmentId: a.id });
      out.added.push(role.name);
    } catch (err) {
      out.errors.push(`${role.name}: ${err instanceof Error ? err.message : "failed"}`);
    }
  }
  return out;
}
