import { prisma } from "@/lib/db";
import { staffOrResponse } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Sections (subjects) already used in one role bank, with question counts — for the section picker on Write question. */
export async function GET(req: Request) {
  const user = await staffOrResponse("questions.manage");
  if (user instanceof Response) return user;
  const role = new URL(req.url).searchParams.get("role")?.trim();
  if (!role) return jsonError(400, "role is required", "VALIDATION");
  const rows = await prisma.question.groupBy({
    by: ["subject"],
    where: { jobRoleId: role, status: { not: "ARCHIVED" } },
    _count: { _all: true },
    orderBy: { _count: { subject: "desc" } },
    take: 200,
  });
  const m = new Map<string, number>();
  for (const r of rows) {
    const name = r.subject?.trim() || "General";
    m.set(name, (m.get(name) ?? 0) + r._count._all);
  }
  return jsonOk({ sections: [...m.entries()].map(([name, count]) => ({ name, count })) });
}
