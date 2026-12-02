import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "./db";
import { can, type Permission } from "./permissions";
import { STAFF_COOKIE, verifyStaff, type StaffRole } from "./session-token";

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
}

/** Current staff user, re-validated against the DB (deactivated users lose access immediately). */
export async function getStaff(): Promise<StaffUser | null> {
  const store = await cookies();
  const claims = await verifyStaff(store.get(STAFF_COOKIE)?.value);
  if (!claims) return null;
  const user = await prisma.user.findUnique({
    where: { id: claims.sub },
    select: { id: true, name: true, email: true, role: true, active: true },
  });
  if (!user || !user.active) return null;
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

/** For pages and server actions: redirects when unauthenticated / unauthorised. */
export async function requireStaff(perm?: Permission): Promise<StaffUser> {
  const user = await getStaff();
  if (!user) redirect("/login");
  if (perm && !can(user.role, perm)) redirect("/console/forbidden");
  return user;
}

/** For route handlers: returns a Response on failure instead of redirecting. */
export async function staffOrResponse(perm?: Permission): Promise<StaffUser | Response> {
  const user = await getStaff();
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (perm && !can(user.role, perm)) return Response.json({ error: "Forbidden" }, { status: 403 });
  return user;
}

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
}
