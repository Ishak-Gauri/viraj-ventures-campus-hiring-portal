"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { fieldErrors, questionInputSchema } from "@/lib/validators";
import type { ActionState } from "@/lib/action-state";

const LOCKED_ASSESSMENT = ["PUBLISHED", "ACTIVE", "CLOSED"] as const;

function toData(q: ReturnType<typeof questionInputSchema.parse>) {
  return {
    ...q,
    options: q.options as unknown as Prisma.InputJsonValue,
    rubric: q.rubric?.length ? (q.rubric as unknown as Prisma.InputJsonValue) : Prisma.DbNull,
    expectedAnswer: q.expectedAnswer || null,
    explanation: q.explanation || null,
    subject: q.subject || null,
    topic: q.topic || q.subject || "General",
  };
}

export async function saveQuestion(id: string | null, _: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff("questions.manage");
  let payload: unknown;
  try {
    payload = JSON.parse(String(fd.get("payload") ?? "{}"));
  } catch {
    return { error: "Invalid form data." };
  }
  const parsed = questionInputSchema.safeParse(payload);
  if (!parsed.success) return { error: "Please fix the highlighted fields.", fields: fieldErrors(parsed.error) };
  const data = toData(parsed.data);
  if (!(await prisma.jobRole.findUnique({ where: { id: data.jobRoleId }, select: { id: true } })))
    return { error: "Choose a valid job role (question bank).", fields: { jobRoleId: "Required" } };

  if (!id) {
    // Written from a test paper's section? It must be an editable paper of the same role.
    const sectionId = String(fd.get("addToSection") ?? "").trim() || null;
    const section = sectionId
      ? await prisma.section.findUnique({ where: { id: sectionId }, select: { id: true, title: true, assessment: { select: { id: true, status: true, jobRoleId: true } } } })
      : null;
    if (sectionId && !section) return { error: "That test paper section no longer exists." };
    if (section && !["DRAFT", "REVIEW"].includes(section.assessment.status))
      return { error: "This test paper is published, so its sections are locked. Make a new version to add questions." };
    if (section && section.assessment.jobRoleId !== data.jobRoleId)
      return { error: "The question must use the same job role as the test paper.", fields: { jobRoleId: "Must match the test paper" } };
    if (section && !data.subject) data.subject = section.title;

    const approve = fd.get("approve") === "on";
    const q = await prisma.$transaction(async (tx) => {
      const created = await tx.question.create({
        data: { ...data, source: "MANUAL", status: approve ? "APPROVED" : "DRAFT", createdById: user.id, ...(approve ? { approvedById: user.id, approvedAt: new Date() } : {}) },
      });
      if (section) await tx.sectionQuestion.create({ data: { sectionId: section.id, questionId: created.id } });
      return created;
    });
    await audit({ type: "STAFF", id: user.id }, "question.created", { type: "Question", id: q.id }, { approved: approve, sectionId: section?.id ?? null });
    revalidatePath(`/console/banks/${data.jobRoleId}`);
    if (section) revalidatePath(`/console/assessments/${section.assessment.id}`);

    if (fd.get("next") === "another") {
      const p = new URLSearchParams({ role: data.jobRoleId, saved: approve ? "approved" : "draft" });
      if (section) p.set("section", section.id);
      else if (data.subject) p.set("subject", data.subject);
      redirect(`/console/questions/new?${p}`);
    }
    if (section) redirect(`/console/assessments/${section.assessment.id}#section-${section.id}`);
    redirect(`/console/questions/${q.id}?saved=1`);
  }

  const existing = await prisma.question.findUniqueOrThrow({
    where: { id },
    include: { pools: { select: { section: { select: { assessment: { select: { status: true } } } } } } },
  });
  const lockedByAssessment = existing.pools.some((p) => (LOCKED_ASSESSMENT as readonly string[]).includes(p.section.assessment.status));

  if (lockedByAssessment) {
    // Copy-on-write: published assessments keep the old version; the edit becomes a new draft version.
    const v = await prisma.question.create({
      data: {
        ...data,
        source: existing.source,
        status: "DRAFT",
        parentId: existing.id,
        version: existing.version + 1,
        aiMeta: (existing.aiMeta ?? undefined) as Prisma.InputJsonValue | undefined,
        createdById: user.id,
      },
    });
    await audit({ type: "STAFF", id: user.id }, "question.versioned", { type: "Question", id: v.id }, { parentId: existing.id });
    redirect(`/console/questions/${v.id}?versioned=1`);
  }

  await prisma.question.update({
    where: { id },
    data: {
      ...data,
      version: { increment: 1 },
      // Content changes require re-approval.
      status: existing.status === "APPROVED" ? "DRAFT" : existing.status,
      flags: existing.flags.filter((f) => f !== "POSSIBLE_DUPLICATE"),
      approvedById: existing.status === "APPROVED" ? null : existing.approvedById,
      approvedAt: existing.status === "APPROVED" ? null : existing.approvedAt,
    },
  });
  await audit({ type: "STAFF", id: user.id }, "question.updated", { type: "Question", id });
  revalidatePath(`/console/questions/${id}`);
  return { ok: true, message: existing.status === "APPROVED" ? "Saved. The question was moved back to Draft and needs re-approval." : "Saved." };
}

export async function setQuestionStatus(ids: string[], status: "APPROVED" | "REJECTED" | "ARCHIVED" | "DRAFT") {
  const user = await requireStaff("questions.manage");
  if (!ids.length) return;
  if (status === "ARCHIVED") {
    const inUse = await prisma.sectionQuestion.count({
      where: { questionId: { in: ids }, section: { assessment: { status: { in: [...LOCKED_ASSESSMENT] } } } },
    });
    if (inUse) throw new Error("Some questions are used by a published assessment and cannot be archived.");
  }
  await prisma.question.updateMany({
    where: { id: { in: ids } },
    data:
      status === "APPROVED"
        ? { status, approvedById: user.id, approvedAt: new Date() }
        : { status, approvedById: null, approvedAt: null },
  });
  await audit({ type: "STAFF", id: user.id }, `question.${status.toLowerCase()}`, null, { ids });
  revalidatePath("/console/questions");
  revalidatePath("/console/banks", "layout");
}

export async function bulkStatusAction(fd: FormData) {
  const ids = fd.getAll("ids").map(String).filter(Boolean);
  if (String(fd.get("status")) === "DELETE") return deleteQuestions(ids);
  const status = String(fd.get("status")) as "APPROVED" | "REJECTED" | "ARCHIVED";
  if (!["APPROVED", "REJECTED", "ARCHIVED"].includes(status)) return;
  await setQuestionStatus(ids, status);
}

export async function singleStatusAction(id: string, status: "APPROVED" | "REJECTED" | "ARCHIVED" | "DRAFT") {
  await setQuestionStatus([id], status);
  revalidatePath(`/console/questions/${id}`);
}

export async function deleteQuestion(id: string) {
  const user = await requireStaff("questions.manage");
  const used = await prisma.question.findUniqueOrThrow({
    where: { id },
    select: { _count: { select: { attemptQuestions: true, pools: true } } },
  });
  if (used._count.attemptQuestions > 0 || used._count.pools > 0) {
    throw new Error("This question has been used or is in an assessment pool. Archive it instead.");
  }
  await prisma.question.delete({ where: { id } });
  await audit({ type: "STAFF", id: user.id }, "question.deleted", { type: "Question", id });
  redirect("/console/questions");
}

/** Bulk delete: never-used questions are deleted; questions already used in tests are archived instead. */
export async function deleteQuestions(ids: string[]) {
  const user = await requireStaff("questions.manage");
  if (!ids.length) return;
  const rows = await prisma.question.findMany({
    where: { id: { in: ids } },
    select: { id: true, _count: { select: { attemptQuestions: true } } },
  });
  const unused = rows.filter((r) => r._count.attemptQuestions === 0).map((r) => r.id);
  const used = rows.filter((r) => r._count.attemptQuestions > 0).map((r) => r.id);
  if (unused.length) {
    await prisma.sectionQuestion.deleteMany({ where: { questionId: { in: unused }, section: { assessment: { status: { in: ["DRAFT", "REVIEW"] } } } } });
    const stillPooled = await prisma.sectionQuestion.findMany({ where: { questionId: { in: unused } }, select: { questionId: true } });
    const blocked = new Set(stillPooled.map((p) => p.questionId));
    const del = unused.filter((id) => !blocked.has(id));
    if (del.length) await prisma.question.deleteMany({ where: { id: { in: del } } });
    used.push(...unused.filter((id) => blocked.has(id)));
  }
  if (used.length) await prisma.question.updateMany({ where: { id: { in: used } }, data: { status: "ARCHIVED" } });
  await audit({ type: "STAFF", id: user.id }, "question.bulk_deleted", null, { requested: ids.length, archivedInstead: used.length });
  revalidatePath("/console/questions");
  revalidatePath("/console/banks", "layout");
}
