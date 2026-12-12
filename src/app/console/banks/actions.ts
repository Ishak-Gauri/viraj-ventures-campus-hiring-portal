"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import type { ActionState } from "@/lib/action-state";
import { cleanName } from "@/lib/role-search";

const schema = z.object({
  name: z.string().transform(cleanName).pipe(z.string().min(2, "Enter a role name").max(120)),
  description: z.string().trim().max(1000).optional().default(""),
});

/** Role names are unique ignoring capitals ("Sales Executive" = "sales executive"). */
async function nameTaken(name: string, exceptId?: string) {
  const hit = await prisma.jobRole.findFirst({
    where: { name: { equals: name, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { name: true },
  });
  return hit?.name ?? null;
}

export async function createRole(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff("banks.manage");
  const parsed = schema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const dup = await nameTaken(parsed.data.name);
  if (dup) return { error: `A role bank named “${dup}” already exists. Open it from the list instead of creating a new one.` };
  let id: string;
  try {
    const r = await prisma.jobRole.create({ data: { name: parsed.data.name, description: parsed.data.description || null } });
    id = r.id;
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return { error: "A role with this name already exists." };
    throw err;
  }
  await audit({ type: "STAFF", id: user.id }, "role.created", { type: "JobRole", id }, parsed.data);
  redirect(`/console/banks/${id}`);
}

export async function updateRole(id: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff("banks.manage");
  const parsed = schema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const dup = await nameTaken(parsed.data.name, id);
  if (dup) return { error: `Another role bank is already named “${dup}”. Choose a different name.` };
  try {
    await prisma.jobRole.update({
      where: { id },
      // The description field is no longer on the form: keep whatever is saved (the AI still uses it as context).
      data: {
        name: parsed.data.name,
        ...(fd.has("description") ? { description: parsed.data.description || null } : {}),
        active: fd.get("active") === "on",
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return { error: "A role with this name already exists." };
    throw err;
  }
  await audit({ type: "STAFF", id: user.id }, "role.updated", { type: "JobRole", id }, parsed.data);
  revalidatePath(`/console/banks/${id}`);
  revalidatePath("/console/banks");
  return { ok: true, message: "Role saved." };
}

export async function deleteRole(id: string) {
  const user = await requireStaff("banks.manage");
  const used = await prisma.jobRole.findUniqueOrThrow({ where: { id }, select: { _count: { select: { questions: true, assessments: true } } } });
  if (used._count.questions || used._count.assessments) throw new Error("This role has questions or assessments. Deactivate it instead.");
  await prisma.jobRole.delete({ where: { id } });
  await audit({ type: "STAFF", id: user.id }, "role.deleted", { type: "JobRole", id });
  redirect("/console/banks");
}

/** Move selected questions (e.g. old unassigned ones) into this role bank. */
export async function assignToRole(roleId: string, fd: FormData) {
  const user = await requireStaff("banks.manage");
  const ids = fd.getAll("ids").map(String).filter(Boolean);
  if (!ids.length) return;
  await prisma.question.updateMany({ where: { id: { in: ids }, jobRoleId: null }, data: { jobRoleId: roleId } });
  await audit({ type: "STAFF", id: user.id }, "role.questions_assigned", { type: "JobRole", id: roleId }, { count: ids.length });
  revalidatePath(`/console/banks/${roleId}`);
}

/** Active roles appear in pickers (AI generator, assessments, drives). Inactive ones are hidden but kept. */
export async function setRoleActive(id: string, active: boolean) {
  const user = await requireStaff("banks.manage");
  await prisma.jobRole.update({ where: { id }, data: { active } });
  await audit({ type: "STAFF", id: user.id }, active ? "role.activated" : "role.deactivated", { type: "JobRole", id });
  revalidatePath("/console/banks");
}

/**
 * Delete a role bank from the list.
 * - Questions never used in a test are deleted.
 * - Questions already used in tests are kept (inactive, no role) so old results stay correct.
 * - Tests (assessments) are kept but lose their role link; published tests keep working.
 */
export async function deleteRoleFromList(id: string) {
  const user = await requireStaff("banks.manage");
  const role = await prisma.jobRole.findUnique({ where: { id }, select: { name: true } });
  if (!role) return;
  const qs = await prisma.question.findMany({
    where: { jobRoleId: id },
    select: { id: true, _count: { select: { attemptQuestions: true } } },
  });
  const unused = qs.filter((q) => q._count.attemptQuestions === 0).map((q) => q.id);
  const used = qs.filter((q) => q._count.attemptQuestions > 0).map((q) => q.id);
  // Unused questions sitting in a published pool must stay too (tests draw from their snapshot).
  const lockedPool = new Set(
    (
      await prisma.sectionQuestion.findMany({
        where: { questionId: { in: unused }, section: { assessment: { status: { in: ["PUBLISHED", "ACTIVE", "CLOSED"] } } } },
        select: { questionId: true },
      })
    ).map((p) => p.questionId),
  );
  const del = unused.filter((q) => !lockedPool.has(q));
  const keep = [...used, ...unused.filter((q) => lockedPool.has(q))];
  await prisma.$transaction([
    prisma.sectionQuestion.deleteMany({ where: { questionId: { in: del } } }),
    prisma.question.deleteMany({ where: { id: { in: del } } }),
    prisma.question.updateMany({ where: { id: { in: keep } }, data: { status: "ARCHIVED", jobRoleId: null } }),
    prisma.assessment.updateMany({ where: { jobRoleId: id }, data: { jobRoleId: null } }),
    prisma.jobRole.delete({ where: { id } }),
  ]);
  await audit({ type: "STAFF", id: user.id }, "role.deleted", { type: "JobRole", id }, { name: role.name, questionsDeleted: del.length, questionsKept: keep.length });
  revalidatePath("/console/banks");
  revalidatePath("/console/assessments");
  revalidatePath("/console/questions");
}

type BankStatus = "APPROVED" | "REJECTED" | "ARCHIVED" | "DELETE";

/** Run a status change for questions of a role bank; errors come back as a notice on the bank page. */
async function runBankQuestions(roleId: string, ids: string[], status: BankStatus, back: string) {
  const { setQuestionStatus, deleteQuestions } = await import("../questions/actions");
  let notice: string;
  try {
    if (!ids.length) notice = "Select at least one question first.";
    else {
      if (status === "DELETE") await deleteQuestions(ids);
      else await setQuestionStatus(ids, status);
      const n = ids.length === 1 ? "1 question" : `${ids.length} questions`;
      notice =
        status === "APPROVED" ? `${n} activated — ready to use in tests.`
        : status === "ARCHIVED" ? `${n} made inactive.`
        : status === "REJECTED" ? `${n} rejected.`
        : `${n} deleted (questions already used in a test were made inactive instead).`;
    }
  } catch (err) {
    notice = err instanceof Error ? err.message : "Could not update the questions.";
  }
  revalidatePath(`/console/banks/${roleId}`);
  const qs = new URLSearchParams(back.startsWith("?") ? back.slice(1) : back);
  qs.set("notice", notice);
  redirect(`/console/banks/${roleId}?${qs.toString()}`);
}

/** Bulk bar on the role bank page: fields ids[] and status (APPROVED | REJECTED | ARCHIVED | DELETE). */
export async function bankBulkAction(roleId: string, fd: FormData) {
  const status = String(fd.get("status")) as BankStatus;
  if (!["APPROVED", "REJECTED", "ARCHIVED", "DELETE"].includes(status)) return;
  await runBankQuestions(roleId, fd.getAll("ids").map(String).filter(Boolean), status, String(fd.get("back") ?? ""));
}

/** One row's Activate / Make inactive / Delete button on the role bank page. */
export async function bankRowAction(roleId: string, id: string, status: BankStatus, fd: FormData) {
  await runBankQuestions(roleId, [id], status, String(fd.get("back") ?? ""));
}
