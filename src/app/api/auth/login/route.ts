import { cookies } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import { signStaff, STAFF_COOKIE } from "@/lib/session-token";
import { audit } from "@/lib/audit";
import { jsonError, jsonOk } from "@/lib/api";

export const dynamic = "force-dynamic";

const schema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1).max(200) });

/** JSON staff login (for Postman / API clients). Sets the same httpOnly cookie as the login page. */
export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonError(400, "Send { email, password }", "VALIDATION");
  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  if (!user || !user.active || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
    await audit({ type: "STAFF", id: user?.id ?? null }, "auth.login_failed", null, { email: parsed.data.email, via: "api" });
    return jsonError(401, "Invalid email or password", "INVALID_CREDENTIALS");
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
  await audit({ type: "STAFF", id: user.id }, "auth.login", null, { via: "api" });
  return jsonOk({ ok: true, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
}

/** Logout */
export async function DELETE() {
  (await cookies()).delete(STAFF_COOKIE);
  return jsonOk({ ok: true });
}