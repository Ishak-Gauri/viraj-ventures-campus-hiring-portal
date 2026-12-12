import type { Difficulty, Prisma, QuestionType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { staffOrResponse } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";
import { stripMarkdown } from "@/components/rich-text";

export const dynamic = "force-dynamic";

const PER_PAGE = 10;
const MAX_IDS = 1000;
const TYPES = ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SUBJECTIVE"];
const DIFFS = ["EASY", "MEDIUM", "HARD"];
const SELECT = { id: true, stem: true, type: true, difficulty: true, marks: true, subject: true, topic: true } as const;

/**
 * Approved questions of one role bank for the "pick questions" table on New test paper.
 * Server-side search, filters and pages of 10, so a bank with 10,000+ questions stays fast.
 * `ids=1` returns only the ids (and subjects) of every match (max 1000) for "select all matching".
 */
export async function GET(req: Request) {
  const user = await staffOrResponse("assessments.manage");
  if (user instanceof Response) return user;
  const sp = new URL(req.url).searchParams;
  const role = sp.get("role")?.trim();
  if (!role) return jsonError(400, "role is required", "VALIDATION");
  const q = (sp.get("q") ?? "").trim().slice(0, 120);
  const subject = (sp.get("subject") ?? "").trim().slice(0, 120);
  const difficulty = sp.get("difficulty") ?? "";
  const type = sp.get("type") ?? "";
  const page = Math.max(1, Math.min(100000, Number(sp.get("page")) || 1));

  const base: Prisma.QuestionWhereInput = { jobRoleId: role, status: "APPROVED" };
  const and: Prisma.QuestionWhereInput[] = [];
  if (q) and.push({ OR: [{ stem: { contains: q, mode: "insensitive" } }, { topic: { contains: q, mode: "insensitive" } }] });
  if (subject) and.push(subject === "General" ? { OR: [{ subject: null }, { subject: "" }, { subject: "General" }] } : { subject });
  const where: Prisma.QuestionWhereInput = {
    ...base,
    ...(and.length ? { AND: and } : {}),
    ...(DIFFS.includes(difficulty) ? { difficulty: difficulty as Difficulty } : {}),
    ...(TYPES.includes(type) ? { type: type as QuestionType } : {}),
  };
  const orderBy: Prisma.QuestionOrderByWithRelationInput[] = [{ createdAt: "desc" }, { id: "desc" }];

  if (sp.get("ids") === "1") {
    const rows = await prisma.question.findMany({ where, orderBy, take: MAX_IDS, select: SELECT });
    return jsonOk({ questions: rows.map(clean), capped: rows.length === MAX_IDS });
  }

  const [total, rows, subjects, bankTotal] = await Promise.all([
    prisma.question.count({ where }),
    prisma.question.findMany({ where, orderBy, skip: (page - 1) * PER_PAGE, take: PER_PAGE, select: SELECT }),
    prisma.question.groupBy({ by: ["subject"], where: base, _count: { _all: true }, orderBy: { subject: "asc" } }),
    prisma.question.count({ where: base }),
  ]);
  return jsonOk({
    total,
    bankTotal,
    page,
    perPage: PER_PAGE,
    subjects: mergeSubjects(subjects),
    questions: rows.map(clean),
  });
}

function clean(q: { id: string; stem: string; type: string; difficulty: string; marks: number; subject: string | null; topic: string | null }) {
  return { ...q, stem: stripMarkdown(q.stem).slice(0, 260), subject: q.subject || "General" };
}

/** null, "" and "General" all show as one "General" subject. */
function mergeSubjects(rows: { subject: string | null; _count: { _all: number } }[]) {
  const m = new Map<string, number>();
  for (const r of rows) {
    const name = r.subject?.trim() || "General";
    m.set(name, (m.get(name) ?? 0) + r._count._all);
  }
  return [...m.entries()].map(([name, count]) => ({ name, count }));
}
