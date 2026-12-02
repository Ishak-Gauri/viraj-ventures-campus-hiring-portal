"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { hashPassword, PASSWORD_RULE, tempPassword, verifyPassword } from "@/lib/password";
import type { ActionState } from "@/lib/action-state";

const ROLES = ["SYSTEM_ADMIN", "ASSESSMENT_ADMIN", "HR", "EVALUATOR"] as const;

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(ROLES),
});

export async function createUser(_: ActionState, fd: FormData): Promise<ActionState> {
  const admin = await requireStaff("users.manage");
  const parsed = createSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: "Enter a name, valid email and role." };
  const pwd = tempPassword();
  try {
    const u = await prisma.user.create({ data: { ...parsed.data, passwordHash: await hashPassword(pwd) } });
    await audit({ type: "STAFF", id: admin.id }, "user.created", { type: "User", id: u.id }, { role: u.role });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return { error: "A user with this email already exists." };
    throw err;
  }
  revalidatePath("/console/users");
  return { ok: true, message: `User created. Share these sign-in details securely — the password is shown only once.\nEmail: ${parsed.data.email}\nTemporary password: ${pwd}` };
}

export async function updateUser(id: string, fd: FormData) {
  const admin = await requireStaff("users.manage");
  const role = String(fd.get("role"));
  const active = fd.get("active") === "on";
  if (!(ROLES as readonly string[]).includes(role)) return;
  if (id === admin.id && (!active || role !== "SYSTEM_ADMIN")) return; // can't lock yourself out
  await prisma.user.update({ where: { id }, data: { role: role as (typeof ROLES)[number], active } });
  await audit({ type: "STAFF", id: admin.id }, "user.updated", { type: "User", id }, { role, active });
  revalidatePath("/console/users");
}

export async function resetPassword(id: string, _: ActionState): Promise<ActionState> {
  const admin = await requireStaff("users.manage");
  const pwd = tempPassword();
  const u = await prisma.user.update({ where: { id }, data: { passwordHash: await hashPassword(pwd) } });
  await audit({ type: "STAFF", id: admin.id }, "user.password_reset", { type: "User", id });
  return { ok: true, message: `New temporary password for ${u.email}: ${pwd}` };
}

export async function changeOwnPassword(_: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireStaff();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  if (next !== String(fd.get("confirm") ?? "")) return { error: "New passwords do not match." };
  if (!PASSWORD_RULE.test(next)) return { error: "Use at least 10 characters with upper- and lower-case letters and a number." };
  const u = await prisma.user.findUniqueOrThrow({ where: { id: me.id } });
  if (!(await verifyPassword(current, u.passwordHash))) return { error: "Current password is incorrect." };
  await prisma.user.update({ where: { id: me.id }, data: { passwordHash: await hashPassword(next) } });
  await audit({ type: "STAFF", id: me.id }, "user.password_changed", { type: "User", id: me.id });
  return { ok: true, message: "Password changed." };
}

/** Delete a staff user. If they have history (decisions, reviews, notes, questions) they are deactivated instead. */
export async function deleteUser(id: string) {
  const admin = await requireStaff("users.manage");
  if (id === admin.id) throw new Error("You cannot delete your own account.");
  const u = await prisma.user.findUnique({ where: { id }, select: { email: true, role: true } });
  if (!u) return;
  if (u.role === "SYSTEM_ADMIN") {
    const admins = await prisma.user.count({ where: { role: "SYSTEM_ADMIN", active: true, id: { not: id } } });
    if (admins === 0) throw new Error("Keep at least one active System admin.");
  }
  try {
    await prisma.user.delete({ where: { id } });
    await audit({ type: "STAFF", id: admin.id }, "user.deleted", { type: "User", id }, { email: u.email });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && (err.code === "P2003" || err.code === "P2014")) {
      await prisma.user.update({ where: { id }, data: { active: false } });
      await audit({ type: "STAFF", id: admin.id }, "user.deactivated", { type: "User", id }, { email: u.email, reason: "has history; delete blocked" });
    } else throw err;
  }
  revalidatePath("/console/users");
}
