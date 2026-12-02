"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/password";
import { signStaff, STAFF_COOKIE } from "@/lib/session-token";
import { audit } from "@/lib/audit";
import { homeFor } from "@/lib/permissions";

export interface LoginState {
  error?: string;
}

const schema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(200),
  next: z.string().optional(),
});

// Fallback hash so unknown emails take as long as wrong passwords (no user enumeration by timing).
let dummyHash: Promise<string> | null = null;
const getDummyHash = () => (dummyHash ??= hashPassword("timing-equalizer-not-a-real-password"));

export async function loginAction(_: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = schema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Enter a valid email and password." };
  const { email, password, next } = parsed.data;
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;

  const user = await prisma.user.findUnique({ where: { email } });
  const ok = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()));
  if (!user || !ok || !user.active) {
    await audit({ type: "STAFF", id: user?.id ?? null }, "auth.login_failed", null, { email }, { ip });
    return { error: "Invalid email or password." };
  }

  const token = await signStaff({ sub: user.id, role: user.role, name: user.name, email: user.email });
  (await cookies()).set(STAFF_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 10,
  });
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit({ type: "STAFF", id: user.id }, "auth.login", null, undefined, { ip });

  const safeNext = next && next.startsWith("/console") && !next.startsWith("//") ? next : homeFor(user.role);
  redirect(safeNext);
}

export async function logoutAction() {
  (await cookies()).delete(STAFF_COOKIE);
  redirect("/login");
}
