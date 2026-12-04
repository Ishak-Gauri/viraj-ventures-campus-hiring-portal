import "server-only";
import { prisma } from "./db";
import { candidateOrder, candidateWhere, type CandidateFilterParams } from "./candidate-filters";

/** Filter fields of the Candidates page that "select all matching" carries along. */
export const FILTER_KEYS = ["drive", "role", "q", "college", "course", "state", "rec", "decision", "min", "max", "sort"] as const;

export function filtersFrom(get: (key: string) => unknown): CandidateFilterParams {
  const out: Record<string, string> = {};
  for (const k of FILTER_KEYS) {
    const v = get(k);
    if (typeof v === "string" && v.trim()) out[k] = v.trim().slice(0, 200);
  }
  return out as CandidateFilterParams;
}

/**
 * Candidate ids a bulk action applies to: the ticked boxes, or — when "select all matching" is
 * on — every candidate matching the page filters (re-evaluated on the server, never trusted from
 * the browser). `cap` limits how many one action may touch.
 */
export async function resolveSelection(get: (key: string) => unknown, getAll: (key: string) => unknown[], cap: number) {
  const all = get("allMatching") === "1";
  if (!all) {
    const ids = [...new Set(getAll("ids").map(String).filter(Boolean))];
    return { ids: ids.slice(0, cap), total: ids.length, all };
  }
  const filters = filtersFrom(get);
  const where = candidateWhere(filters);
  const [rows, total] = await Promise.all([
    prisma.candidate.findMany({ where, orderBy: candidateOrder(filters.sort), select: { id: true }, take: cap }),
    prisma.candidate.count({ where }),
  ]);
  return { ids: rows.map((r) => r.id), total, all };
}
