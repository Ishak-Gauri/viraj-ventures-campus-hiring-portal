"use server";

import { revalidatePath } from "next/cache";
import { uniqueAssessmentSlug } from "@/lib/assessment-slug";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { assessmentInputSchema, fieldErrors, sectionInputSchema } from "@/lib/validators";
import { validateForPublish } from "@/lib/assessment-validate";
import { invalidateBlueprint } from "@/lib/blueprint";
import type { ActionState } from "@/lib/action-state";
import { cleanName } from "@/lib/role-search";
import type { DifficultyT } from "@/lib/types";

const EDITABLE = ["DRAFT", "REVIEW"];

async function assertEditable(assessmentId: string) {
  const a = await prisma.assessment.findUniqueOrThrow({ where: { id: assessmentId }, select: { status: true } });
  if (!EDITABLE.includes(a.status)) throw new Error("Published assessments are read-only. Create a new version to make changes.");
}

function parseAssessment(fd: FormData) {
  return assessmentInputSchema.safeParse({
    jobRoleId: fd.get("jobRoleId") ?? "",
    title: fd.get("title"),
    description: fd.get("description") ?? "",
    instructions: fd.get("instructions") ?? "",
    durationMinutes: fd.get("durationMinutes"),
    passPercentage: fd.get("passPercentage"),
    conditionalPercentage: fd.get("conditionalPercentage") || null,
    negativeMarking: fd.get("negativeMarking") === "on",
    useSectionWeightage: fd.get("useSectionWeightage") === "on",
    shuffleQuestions: fd.get("shuffleQuestions") === "on",
    shuffleOptions: fd.get("shuffleOptions") === "on",
  });
}

/**
 * Test names are unique (ignoring capitals and extra spaces). Versions of one test (v1, v2 …) share
 * a name, so `except` lists the tests that may keep it: the test itself when it is renamed.
 */
async function titleTaken(title: string, exceptIds: string[] = []): Promise<boolean> {
  const hit = await prisma.assessment.findFirst({
    where: { title: { equals: title, mode: "insensitive" }, ...(exceptIds.length ? { id: { notIn: exceptIds } } : {}) },
    select: { id: true },
  });
  return !!hit;
}
const TITLE_TAKEN = "A test paper with this name already exists. Use a different name, e.g. add the round or year.";

export async function createAssessment(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff("assessments.manage");
  const parsed = parseAssessment(fd);
  if (!parsed.success) return { error: "Please fix the highlighted fields.", fields: fieldErrors(parsed.error) };
  parsed.data.title = cleanName(parsed.data.title);
  if (await titleTaken(parsed.data.title)) return { error: TITLE_TAKEN, fields: { title: "Name already used" } };
  const picks = [...new Set(fd.getAll("pick").map(String).filter(Boolean))].slice(0, 1000);
  const chosen = picks.length
    ? await prisma.question.findMany({
        where: { id: { in: picks }, jobRoleId: parsed.data.jobRoleId, status: "APPROVED" },
        select: { id: true, subject: true },
      })
    : [];
  const a = await prisma.$transaction(async (tx) => {
    const created = await tx.assessment.create({ data: { ...parsed.data, createdById: user.id } });
    // One section per subject. The form may rename a section or give each student fewer (random) questions.
    const keys = fd.getAll("secKey").map(String);
    const titles = fd.getAll("secTitle").map(String);
    const counts = fd.getAll("secCount").map((v) => Math.floor(Number(v) || 0));
    const cfg = new Map(keys.map((k, i) => [k, { title: cleanName(titles[i] ?? "").slice(0, 120), count: counts[i] ?? 0 }]));
    const groups = new Map<string, string[]>();
    for (const q of chosen) {
      const key = q.subject?.trim() || "General";
      groups.set(key, [...(groups.get(key) ?? []), q.id]);
    }
    const used = new Set<string>();
    let order = 0;
    for (const [key, ids] of groups) {
      const c = cfg.get(key);
      let title = c?.title || key;
      for (let n = 2; used.has(title.toLowerCase()); n++) title = `${c?.title || key} (${n})`;
      used.add(title.toLowerCase());
      const questionCount = c?.count && c.count > 0 ? Math.min(c.count, ids.length) : ids.length;
      const sec = await tx.section.create({ data: { assessmentId: created.id, title, order: order++, questionCount, weightage: 1 } });
      await tx.sectionQuestion.createMany({ data: ids.map((questionId) => ({ sectionId: sec.id, questionId })), skipDuplicates: true });
    }
    return created;
  });
  await audit({ type: "STAFF", id: user.id }, "assessment.created", { type: "Assessment", id: a.id }, { pickedQuestions: chosen.length });
  redirect(`/console/assessments/${a.id}`);
}

export async function updateAssessment(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff("assessments.manage");
  await assertEditable(id);
  const parsed = parseAssessment(fd);
  if (!parsed.success) return { error: "Please fix the highlighted fields.", fields: fieldErrors(parsed.error) };
  parsed.data.title = cleanName(parsed.data.title);
  // Renamed? The new name must not belong to another test. (Keeping the name is always fine: versions share it.)
  const current = await prisma.assessment.findUniqueOrThrow({ where: { id }, select: { title: true, version: true } });
  if (current.title.toLowerCase() !== parsed.data.title.toLowerCase() && (await titleTaken(parsed.data.title, [id])))
    return { error: TITLE_TAKEN, fields: { title: "Name already used" } };
  // The form no longer has the staff note / extra instructions fields: keep whatever is saved.
  const { description, instructions, ...rest } = parsed.data;
  await prisma.assessment.update({
    where: { id },
    data: {
      ...rest,
      ...(fd.has("description") ? { description } : {}),
      ...(fd.has("instructions") ? { instructions } : {}),
      // Renamed → the readable address follows the new name.
      ...(current.title !== parsed.data.title ? { slug: await uniqueAssessmentSlug(parsed.data.title, current.version, id) } : {}),
    },
  });
  await audit({ type: "STAFF", id: user.id }, "assessment.updated", { type: "Assessment", id });
  revalidatePath(`/console/assessments/${id}`);
  revalidatePath("/console/assessments");
  redirect(`/console/assessments/${id}`);
}

type SectionParse =
  | { ok: true; data: Omit<Prisma.SectionUncheckedCreateInput, "assessmentId" | "order"> }
  | { ok: false; state: ActionState };

function parseSection(fd: FormData): SectionParse {
  const raw = Object.fromEntries(fd);
  const parsed = sectionInputSchema.safeParse({ ...raw, minPercentage: raw.minPercentage === "" ? null : raw.minPercentage });
  if (!parsed.success) return { ok: false, state: { error: "Please fix the section fields.", fields: fieldErrors(parsed.error) } };
  const { easy, medium, hard, ...rest } = parsed.data;
  const mixTotal = easy + medium + hard;
  if (mixTotal > 0 && mixTotal !== rest.questionCount)
    return {
      ok: false,
      state: {
        error: `Easy + Medium + Hard = ${mixTotal}, but each student gets ${rest.questionCount} question(s). Make them equal, or turn off the fixed split.`,
        fields: { questionCount: "Must equal Easy + Medium + Hard" },
      },
    };
  return {
    ok: true,
    data: {
      ...rest,
      description: rest.description || null,
      minPercentage: rest.minPercentage ?? null,
      difficultyMix: mixTotal > 0 ? { EASY: easy, MEDIUM: medium, HARD: hard } : Prisma.DbNull,
    },
  };
}

export async function saveSection(assessmentId: string, sectionId: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff("assessments.manage");
  await assertEditable(assessmentId);
  const r = parseSection(fd);
  if (!r.ok) return r.state;
  if (sectionId) {
    await prisma.section.update({ where: { id: sectionId, assessmentId }, data: r.data });
  } else {
    const order = await prisma.section.count({ where: { assessmentId } });
    await prisma.section.create({ data: { ...r.data, assessmentId, order } });
  }
  await audit({ type: "STAFF", id: user.id }, sectionId ? "section.updated" : "section.created", { type: "Assessment", id: assessmentId });
  revalidatePath(`/console/assessments/${assessmentId}`);
  return { ok: true, message: "Section saved." };
}

export async function deleteSection(assessmentId: string, sectionId: string) {
  const user = await requireStaff("assessments.manage");
  await assertEditable(assessmentId);
  await prisma.section.delete({ where: { id: sectionId, assessmentId } });
  await audit({ type: "STAFF", id: user.id }, "section.deleted", { type: "Assessment", id: assessmentId }, { sectionId });
  revalidatePath(`/console/assessments/${assessmentId}`);
}

export async function moveSection(assessmentId: string, sectionId: string, dir: -1 | 1) {
  await requireStaff("assessments.manage");
  await assertEditable(assessmentId);
  const sections = await prisma.section.findMany({ where: { assessmentId }, orderBy: { order: "asc" }, select: { id: true } });
  const i = sections.findIndex((s) => s.id === sectionId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= sections.length) return;
  [sections[i], sections[j]] = [sections[j], sections[i]];
  await prisma.$transaction(sections.map((s, order) => prisma.section.update({ where: { id: s.id }, data: { order } })));
  revalidatePath(`/console/assessments/${assessmentId}`);
}

export async function addToPool(assessmentId: string, sectionId: string, fd: FormData) {
  const user = await requireStaff("assessments.manage");
  await assertEditable(assessmentId);
  const ids = fd.getAll("ids").map(String).filter(Boolean);
  if (!ids.length) return;
  // Role-wise banks: only questions from this assessment's job role may be added.
  const a = await prisma.assessment.findUniqueOrThrow({ where: { id: assessmentId }, select: { jobRoleId: true } });
  if (!a.jobRoleId) throw new Error("Assign a job role to this assessment first.");
  const allowed = await prisma.question.findMany({ where: { id: { in: ids }, jobRoleId: a.jobRoleId, status: "APPROVED" }, select: { id: true } });
  if (!allowed.length) return;
  await prisma.sectionQuestion.createMany({ data: allowed.map((q) => ({ sectionId, questionId: q.id })), skipDuplicates: true });
  await audit({ type: "STAFF", id: user.id }, "pool.added", { type: "Assessment", id: assessmentId }, { sectionId, count: ids.length });
  revalidatePath(`/console/assessments/${assessmentId}`);
  redirect(`/console/assessments/${assessmentId}#section-${sectionId}`);
}

export async function removeFromPool(assessmentId: string, sectionId: string, questionId: string) {
  await requireStaff("assessments.manage");
  await assertEditable(assessmentId);
  await prisma.sectionQuestion.delete({ where: { sectionId_questionId: { sectionId, questionId } } });
  revalidatePath(`/console/assessments/${assessmentId}`);
}

export async function setAssessmentStatus(id: string, status: "DRAFT" | "REVIEW" | "PUBLISHED" | "CLOSED" | "ARCHIVED") {
  const user = await requireStaff("assessments.manage");
  const a = await prisma.assessment.findUniqueOrThrow({ where: { id }, select: { status: true } });
  const allowed: Record<string, string[]> = {
    DRAFT: ["REVIEW", "ARCHIVED"],
    REVIEW: ["DRAFT", "ARCHIVED"],
    PUBLISHED: ["CLOSED", "ARCHIVED"],
    ACTIVE: ["CLOSED"],
    CLOSED: ["PUBLISHED", "ARCHIVED"],
    ARCHIVED: ["CLOSED"],
  };
  if (!allowed[a.status]?.includes(status)) throw new Error(`Cannot move from ${a.status} to ${status}.`);
  await prisma.assessment.update({ where: { id }, data: { status } });
  invalidateBlueprint(id);
  await audit({ type: "STAFF", id: user.id }, "assessment.status", { type: "Assessment", id }, { from: a.status, to: status });
  revalidatePath(`/console/assessments/${id}`);
  revalidatePath("/console/assessments");
}

export async function publishAssessment(id: string) {
  const user = await requireStaff("assessments.manage");
  const a = await prisma.assessment.findUniqueOrThrow({
    where: { id },
    include: { sections: { orderBy: { order: "asc" }, include: { pool: { include: { question: true } } } } },
  });
  if (!EDITABLE.includes(a.status)) throw new Error("Only draft or in-review assessments can be published.");
  const result = validateForPublish({
    jobRoleId: a.jobRoleId,
    durationMinutes: a.durationMinutes,
    passPercentage: a.passPercentage,
    conditionalPercentage: a.conditionalPercentage,
    sections: a.sections.map((s) => ({
      title: s.title,
      questionCount: s.questionCount,
      difficultyMix: s.difficultyMix as Partial<Record<DifficultyT, number>> | null,
      pool: s.pool.map((p) => p.question),
    })),
  });
  if (!result.ok) throw new Error(`Cannot publish: ${result.errors.join(" ")}`);

  const approvedIds = a.sections.flatMap((s) => s.pool.filter((p) => p.question.status === "APPROVED").map((p) => p.questionId));
  const types = [...new Set(a.sections.flatMap((s) => s.pool.filter((p) => p.question.status === "APPROVED").map((p) => p.question.type)))];

  await prisma.$transaction([
    prisma.assessment.update({
      where: { id },
      data: {
        status: "PUBLISHED",
        publishedAt: new Date(),
        publishedSnapshot: {
          version: a.version,
          totalMarks: result.totalMarks,
          totalQuestions: result.totalQuestions,
          questionTypes: types,
          sections: a.sections.map((s) => ({
            id: s.id,
            title: s.title,
            questionCount: s.questionCount,
            weightage: s.weightage,
            minPercentage: s.minPercentage,
            difficultyMix: s.difficultyMix,
            poolQuestionIds: s.pool.filter((p) => p.question.status === "APPROVED").map((p) => p.questionId),
          })),
          publishedById: user.id,
          publishedAt: new Date().toISOString(),
        } as Prisma.InputJsonValue,
      },
    }),
    prisma.question.updateMany({ where: { id: { in: approvedIds } }, data: { usageCount: { increment: 1 } } }),
  ]);
  invalidateBlueprint(id);
  await audit({ type: "STAFF", id: user.id }, "assessment.published", { type: "Assessment", id }, { version: a.version, totalMarks: result.totalMarks });
  revalidatePath(`/console/assessments/${id}`);
}

/** Copy an assessment (sections + pools) into a new draft version. The original stays untouched. */
export async function newVersion(id: string) {
  const user = await requireStaff("assessments.manage");
  const a = await prisma.assessment.findUniqueOrThrow({ where: { id }, include: { sections: { include: { pool: true } } } });
  const copy = await prisma.$transaction(async (tx) => {
    const n = await tx.assessment.create({
      data: {
        title: a.title,
        jobRoleId: a.jobRoleId,
        description: a.description,
        instructions: a.instructions,
        durationMinutes: a.durationMinutes,
        passPercentage: a.passPercentage,
        conditionalPercentage: a.conditionalPercentage,
        negativeMarking: a.negativeMarking,
        useSectionWeightage: a.useSectionWeightage,
        shuffleQuestions: a.shuffleQuestions,
        shuffleOptions: a.shuffleOptions,
        version: a.version + 1,
        status: "DRAFT",
        createdById: user.id,
      },
    });
    for (const s of a.sections) {
      const ns = await tx.section.create({
        data: {
          assessmentId: n.id,
          title: s.title,
          description: s.description,
          order: s.order,
          questionCount: s.questionCount,
          weightage: s.weightage,
          minPercentage: s.minPercentage,
          difficultyMix: s.difficultyMix === null ? Prisma.DbNull : (s.difficultyMix as Prisma.InputJsonValue),
        },
      });
      if (s.pool.length) await tx.sectionQuestion.createMany({ data: s.pool.map((p) => ({ sectionId: ns.id, questionId: p.questionId })) });
    }
    return n;
  });
  await audit({ type: "STAFF", id: user.id }, "assessment.versioned", { type: "Assessment", id: copy.id }, { from: id });
  redirect(`/console/assessments/${copy.id}`);
}

/** Delete an assessment that was never used (no attempts, not attached to any drive or drive role). */
export async function deleteAssessment(id: string) {
  const user = await requireStaff("assessments.manage");
  const a = await prisma.assessment.findUniqueOrThrow({
    where: { id },
    select: { title: true, _count: { select: { attempts: true, drives: true, roles: true } } },
  });
  if (a._count.attempts || a._count.drives || a._count.roles)
    throw new Error("This assessment is used by a drive or has attempts. Archive it instead.");
  await prisma.assessment.delete({ where: { id } }); // sections + pools cascade; questions stay in their role bank
  invalidateBlueprint(id);
  await audit({ type: "STAFF", id: user.id }, "assessment.deleted", { type: "Assessment", id }, { title: a.title });
  revalidatePath("/console/assessments");
}

/** Quick role assignment from the list (draft / in-review only). */
export async function setAssessmentRole(id: string, fd: FormData) {
  const user = await requireStaff("assessments.manage");
  await assertEditable(id);
  const jobRoleId = String(fd.get("jobRoleId") ?? "");
  if (!(await prisma.jobRole.findUnique({ where: { id: jobRoleId }, select: { id: true } }))) return;
  await prisma.assessment.update({ where: { id }, data: { jobRoleId } });
  await audit({ type: "STAFF", id: user.id }, "assessment.role_set", { type: "Assessment", id }, { jobRoleId });
  revalidatePath("/console/assessments");
  revalidatePath(`/console/assessments/${id}`);
}

/** Change the test time. Allowed for every status except Archived; running tests keep their own end time. */
export async function setAssessmentDuration(id: string, fd: FormData) {
  const user = await requireStaff("assessments.manage");
  const minutes = Math.round(Number(fd.get("durationMinutes")));
  if (!Number.isFinite(minutes) || minutes < 1 || minutes > 600) throw new Error("Test time must be between 1 and 600 minutes.");
  const a = await prisma.assessment.findUniqueOrThrow({ where: { id }, select: { status: true, durationMinutes: true } });
  if (a.status === "ARCHIVED") throw new Error("Archived tests cannot be changed. Restore it first.");
  await prisma.assessment.update({ where: { id }, data: { durationMinutes: minutes } });
  invalidateBlueprint(id);
  await audit({ type: "STAFF", id: user.id }, "assessment.duration_set", { type: "Assessment", id }, { from: a.durationMinutes, to: minutes });
  revalidatePath("/console/assessments");
  revalidatePath(`/console/assessments/${id}`);
  revalidatePath("/");
}
