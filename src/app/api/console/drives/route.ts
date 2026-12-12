import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { staffOrResponse } from "@/lib/auth";
import { jsonOk } from "@/lib/api";
import { can, type Permission } from "@/lib/permissions";

const VIEW_PERMS: Permission[] = ["drives.manage", "dashboard.view", "candidates.view", "scores.review"];

export const dynamic = "force-dynamic";

/**
 * Drives for the "Add to drive" picker on Test papers. Latest first, at most 20 per call,
 * so it stays fast with 10,000+ drives.
 *   ?q=iit            name or link search
 *   ?assessment=<id>  marks drives that already use this test paper
 */
export async function GET(req: Request) {
  const sp = new URL(req.url).searchParams;
  // scope=view: the drive filter on dashboard / scoreboard / review (anyone who can see results)
  const user = await staffOrResponse();
  if (user instanceof Response) return user;
  const allowed = sp.get("scope") === "view" ? VIEW_PERMS.some((p) => can(user.role, p)) : can(user.role, "drives.manage");
  if (!allowed) return Response.json({ error: "Forbidden" }, { status: 403 });
  const q = (sp.get("q") ?? "").trim().slice(0, 100);
  const assessment = sp.get("assessment")?.trim() || null;
  const where: Prisma.DriveWhereInput = {
    status: { not: "ARCHIVED" },
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { code: { contains: q.toLowerCase() } }] } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.drive.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true,
        name: true,
        code: true,
        status: true,
        endsAt: true,
        assessmentId: true,
        _count: { select: { roles: true, candidates: true } },
        ...(assessment ? { roles: { where: { assessmentId: assessment }, select: { id: true }, take: 1 } } : {}),
      },
    }),
    prisma.drive.count({ where }),
  ]);
  return jsonOk({
    total,
    drives: rows.map((d) => ({
      id: d.id,
      name: d.name,
      code: d.code,
      status: d.status,
      endsAt: d.endsAt,
      roles: d._count.roles,
      candidates: d._count.candidates,
      hasPaper: !!assessment && (d.assessmentId === assessment || ("roles" in d && Array.isArray(d.roles) && d.roles.length > 0)),
    })),
  });
}
