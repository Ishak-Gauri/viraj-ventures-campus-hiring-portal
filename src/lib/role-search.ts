import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { bankPools } from "./role-setup";
import { countsFromSnapshot, type SectionCounts } from "./role-test-counts";

/** One job role as the pickers show it. `pools` etc. are only filled when details are asked for. */
export interface RoleSearchItem {
  id: string;
  name: string;
  active: boolean;
  approved: number;
  liveTest: string | null;
  liveQuestions: number | null;
  liveCounts: SectionCounts | null;
  pools: SectionCounts;
}

const EMPTY: SectionCounts = { core: 0, aptitude: 0, written: 0 };

/**
 * Search role banks by name (case-insensitive), best matches first: names that start with the text,
 * then names that contain it. Returns at most `limit` rows, so it stays fast with 10,000+ roles.
 */
export async function searchRoles(opts: {
  q?: string;
  ids?: string[];
  limit?: number;
  activeOnly?: boolean;
  details?: boolean;
}): Promise<{ roles: RoleSearchItem[]; total: number }> {
  const q = (opts.q ?? "").trim().slice(0, 100);
  const limit = Math.min(Math.max(opts.limit ?? 20, 1), 50);
  const base: Prisma.JobRoleWhereInput = {
    ...(opts.activeOnly ? { active: true } : {}),
    ...(opts.ids?.length ? { id: { in: opts.ids.slice(0, 100) } } : {}),
  };
  const select = {
    id: true,
    name: true,
    active: true,
    _count: { select: { questions: { where: { status: "APPROVED" as const } } } },
    assessments: {
      where: { status: { in: ["PUBLISHED" as const, "ACTIVE" as const] } },
      orderBy: { publishedAt: "desc" as const },
      take: 1,
      select: { title: true, version: true, publishedSnapshot: true },
    },
  };
  let rows;
  let total: number;
  if (q) {
    const starts = { ...base, name: { startsWith: q, mode: "insensitive" as const } };
    const contains = { ...base, name: { contains: q, mode: "insensitive" as const }, NOT: { name: { startsWith: q, mode: "insensitive" as const } } };
    const [a, totalAll] = await Promise.all([
      prisma.jobRole.findMany({ where: starts, orderBy: { name: "asc" }, take: limit, select }),
      prisma.jobRole.count({ where: { ...base, name: { contains: q, mode: "insensitive" } } }),
    ]);
    const b = a.length < limit ? await prisma.jobRole.findMany({ where: contains, orderBy: { name: "asc" }, take: limit - a.length, select }) : [];
    rows = [...a, ...b];
    total = totalAll;
  } else {
    [rows, total] = await Promise.all([
      prisma.jobRole.findMany({ where: base, orderBy: { name: "asc" }, take: limit, select }),
      prisma.jobRole.count({ where: base }),
    ]);
  }
  const pools = opts.details ? await bankPools(rows.map((r) => r.id)) : {};
  return {
    total,
    roles: rows.map((r) => {
      const live = r.assessments[0];
      const snap = (live?.publishedSnapshot ?? null) as { totalQuestions?: number } | null;
      return {
        id: r.id,
        name: r.name,
        active: r.active,
        approved: r._count.questions,
        liveTest: live ? `${live.title} (v${live.version})` : null,
        liveQuestions: snap?.totalQuestions ?? null,
        liveCounts: live ? countsFromSnapshot(live.publishedSnapshot) : null,
        pools: pools[r.id] ?? EMPTY,
      };
    }),
  };
}

/** "  Sales   executive " → "Sales executive": the stored form of a role or test name. */
export function cleanName(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}
