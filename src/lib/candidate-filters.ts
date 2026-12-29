import type { AttemptState, HrDecision, Prisma, Recommendation } from "@prisma/client";

export interface CandidateFilterParams {
  drive?: string;
  role?: string;
  q?: string;
  college?: string;
  course?: string;
  state?: string;
  rec?: string;
  decision?: string;
  min?: string;
  max?: string;
  sort?: string;
}

const STATES = ["REGISTERED", "IN_PROGRESS", "SUBMITTED", "EVALUATING", "EVALUATED"];
const RECS = ["PENDING_HR_REVIEW", "QUALIFIED", "NOT_QUALIFIED", "CONDITIONALLY_SELECTED"];
const DECISIONS = ["UNDECIDED", "SELECTED", "CONDITIONALLY_SELECTED", "REJECTED", "ON_HOLD"];

export function candidateWhere(p: CandidateFilterParams): Prisma.CandidateWhereInput {
  const attempt: Prisma.AttemptWhereInput = {};
  if (p.state && STATES.includes(p.state)) attempt.state = p.state as AttemptState;
  if (p.state === "COMPLETED") attempt.state = { in: ["SUBMITTED", "EVALUATING", "EVALUATED"] };
  if (p.state === "PENDING") attempt.OR = [{ state: { in: ["SUBMITTED", "EVALUATING"] } }, { state: "EVALUATED", recommendation: "PENDING_HR_REVIEW" }];
  if (p.rec && RECS.includes(p.rec)) attempt.recommendation = p.rec as Recommendation;
  if (p.decision && DECISIONS.includes(p.decision)) attempt.hrDecision = p.decision as HrDecision;
  const min = p.min ? Number(p.min) : NaN;
  const max = p.max ? Number(p.max) : NaN;
  if (Number.isFinite(min) || Number.isFinite(max)) {
    attempt.percentage = {
      ...(Number.isFinite(min) ? { gte: min } : {}),
      ...(Number.isFinite(max) ? { lte: max } : {}),
    };
  }
  return {
    ...(p.drive ? { driveId: p.drive } : {}),
    ...(p.role ? { role: { is: { title: { contains: p.role, mode: "insensitive" } } } } : {}),
    ...(p.college ? { college: { contains: p.college, mode: "insensitive" } } : {}),
    ...(p.course ? { course: { contains: p.course, mode: "insensitive" } } : {}),
    ...(p.q?.trim() ? { OR: candidateSearch(p.q) } : {}),
    ...(Object.keys(attempt).length ? { attempt: { is: attempt } } : {}),
  };
}

/**
 * The search box. Numbers are matched exactly, so "12" finds roll number 12 only — not 1212,
 * 71673188 or a mobile number that happens to contain 12.
 * - Digits only, 10 or more → a mobile number (also matches with a +91 / spaces in it).
 * - Digits only, shorter → that exact roll number.
 * - Looks like a Candidate ID (VV26-…) → that Candidate ID (start of it is enough).
 * - Anything else → name or e-mail contains it, or the exact roll number (roll numbers can have letters).
 */
export function candidateSearch(raw: string): Prisma.CandidateWhereInput[] {
  const q = raw.trim();
  const digits = q.replace(/[\s+()-]/g, "");
  if (/^[+\d\s()-]+$/.test(q) && /^\d+$/.test(digits)) {
    if (digits.length >= 10) return [{ mobile: { contains: digits.slice(-10) } }, { rollNumber: { equals: q, mode: "insensitive" } }];
    return [{ rollNumber: { equals: q, mode: "insensitive" } }];
  }
  if (/^[A-Za-z]{2}\d{2}-[A-Za-z0-9]{1,}$/.test(q)) {
    return [{ candidateCode: { startsWith: q.toUpperCase(), mode: "insensitive" } }, { rollNumber: { equals: q, mode: "insensitive" } }];
  }
  const or: Prisma.CandidateWhereInput[] = [
    { fullName: { contains: q, mode: "insensitive" } },
    { email: { contains: q, mode: "insensitive" } },
    { rollNumber: { equals: q, mode: "insensitive" } },
  ];
  // Part of a Candidate ID typed without the "VV26-" start, e.g. "PMXF8A".
  if (/^[A-Za-z0-9-]{4,}$/.test(q) && /\d/.test(q)) or.push({ candidateCode: { contains: q, mode: "insensitive" } });
  return or;
}

export function candidateOrder(sort?: string): Prisma.CandidateOrderByWithRelationInput[] {
  switch (sort) {
    case "name":
      return [{ fullName: "asc" }];
    case "recent":
      return [{ createdAt: "desc" }];
    case "submitted":
      return [{ attempt: { submittedAt: { sort: "desc", nulls: "last" } } }, { createdAt: "desc" }];
    default:
      return [{ attempt: { percentage: { sort: "desc", nulls: "last" } } }, { createdAt: "desc" }];
  }
}
