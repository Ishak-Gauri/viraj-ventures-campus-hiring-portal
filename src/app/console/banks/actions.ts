"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import type { ActionState } from "@/lib/action-state";

const schema = z.object({
  name: z.string().trim().min(2, "Enter a role name").max(120),
  description: z.string().trim().max(1000).optional().default(""),
});

export async function createRole(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff("banks.manage");
  const parsed = schema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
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
  try {
    await prisma.jobRole.update({
      where: { id },
      data: { name: parsed.data.name, description: parsed.data.description || null, active: fd.get("active") === "on" },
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

/** Delete from the list. Roles with questions or tests cannot be deleted (deactivate instead). */
export async function deleteRoleFromList(id: string) {
  const user = await requireStaff("banks.manage");
  const used = await prisma.jobRole.findUniqueOrThrow({ where: { id }, select: { _count: { select: { questions: true, assessments: true } } } });
  if (used._count.questions || used._count.assessments) return;
  await prisma.jobRole.delete({ where: { id } });
  await audit({ type: "STAFF", id: user.id }, "role.deleted", { type: "JobRole", id });
  revalidatePath("/console/banks");
}
