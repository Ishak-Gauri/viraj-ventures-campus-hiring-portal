import { prisma } from "@/lib/db";
import { staffOrResponse } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";
import { stripMarkdown } from "@/components/rich-text";

export const dynamic = "force-dynamic";

/** Approved questions of one role bank — used by the "pick questions" list on New test paper. */
export async function GET(req: Request) {
  const user = await staffOrResponse("assessments.manage");
  if (user instanceof Response) return user;
  const role = new URL(req.url).searchParams.get("role")?.trim();
  if (!role) return jsonError(400, "role is required", "VALIDATION");
  const rows = await prisma.question.findMany({
    where: { jobRoleId: role, status: "APPROVED" },
    orderBy: [{ subject: "asc" }, { difficulty: "asc" }, { createdAt: "asc" }],
    take: 2000,
    select: { id: true, stem: true, type: true, difficulty: true, marks: true, subject: true, topic: true },
  });
  return jsonOk({
    questions: rows.map((q) => ({ ...q, stem: stripMarkdown(q.stem).slice(0, 260), subject: q.subject || "General" })),
  });
}
