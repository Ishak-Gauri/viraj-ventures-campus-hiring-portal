import "server-only";
import { prisma } from "./db";
import type { CandidateClaims } from "./session-token";
import { candidatePaths, roleSlug, type CandidatePaths } from "./candidate-urls";

export interface CandidateRoute {
  role: string;
  candidateId: string;
  paths: CandidatePaths;
}

/** The canonical URL parts for the logged-in candidate (role from the drive role, else the test title). */
export async function candidateRoute(session: CandidateClaims): Promise<CandidateRoute | null> {
  const attempt = await prisma.attempt.findUnique({
    where: { id: session.aid },
    select: {
      assessment: { select: { title: true, jobRole: { select: { name: true } } } },
      candidate: { select: { id: true, candidateCode: true, role: { select: { title: true } } } },
    },
  });
  if (!attempt) return null;
  const role = roleSlug(attempt.candidate.role?.title ?? attempt.assessment.jobRole?.name ?? attempt.assessment.title);
  const candidateId = attempt.candidate.candidateCode ?? attempt.candidate.id;
  return { role, candidateId, paths: candidatePaths(role, candidateId) };
}

/** True when the address matches the logged-in candidate (Candidate ID is case-insensitive). */
export function sameRoute(r: CandidateRoute, params: { role: string; candidateId: string }) {
  return r.role === decodeURIComponent(params.role).toLowerCase() && r.candidateId.toUpperCase() === decodeURIComponent(params.candidateId).toUpperCase();
}
