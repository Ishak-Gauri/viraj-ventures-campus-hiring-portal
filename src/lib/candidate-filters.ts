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
    ...(p.q
      ? {
          OR: [
            { fullName: { contains: p.q, mode: "insensitive" } },
            { rollNumber: { contains: p.q, mode: "insensitive" } },
            { email: { contains: p.q, mode: "insensitive" } },
            { candidateCode: { contains: p.q.trim(), mode: "insensitive" } },
            { mobile: { contains: p.q.trim() } },
          ],
        }
      : {}),
    ...(Object.keys(attempt).length ? { attempt: { is: attempt } } : {}),
  };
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
