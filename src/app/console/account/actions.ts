"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { hashPassword, PASSWORD_RULE, verifyPassword } from "@/lib/password";
import type { ActionState } from "@/lib/action-state";

const profileSchema = z.object({
  name: z.string().trim().min(2, "Enter your name (at least 2 letters).").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email."),
  current: z.string().min(1, "Enter your current password to save changes."),
});

/** Admin edits their own name / sign-in email. Needs the current password. */
export async function updateOwnProfile(_: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireStaff();
  const parsed = profileSchema.safeParse(Object.fromEntries(fd));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  const u = await prisma.user.findUniqueOrThrow({ where: { id: me.id } });
  if (!(await verifyPassword(parsed.data.current, u.passwordHash))) return { error: "Current password is incorrect." };
  try {
    await prisma.user.update({ where: { id: me.id }, data: { name: parsed.data.name, email: parsed.data.email } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return { error: "Another account already uses this email." };
    throw err;
  }
  await audit({ type: "STAFF", id: me.id }, "user.profile_updated", { type: "User", id: me.id }, {
    emailChanged: parsed.data.email !== u.email,
    nameChanged: parsed.data.name !== u.name,
  });
  revalidatePath("/console", "layout");
  return { ok: true, message: parsed.data.email !== u.email ? `Saved. Sign in with ${parsed.data.email} from now on.` : "Saved." };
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
  revalidatePath("/console/account");
}
