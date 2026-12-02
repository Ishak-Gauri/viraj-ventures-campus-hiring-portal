import "server-only";
import { cookies } from "next/headers";
import { CANDIDATE_COOKIE, signCandidate, verifyCandidate, type CandidateClaims } from "./session-token";

const secure = process.env.NODE_ENV === "production";

export async function setCandidateSession(claims: CandidateClaims) {
  const token = await signCandidate(claims);
  const store = await cookies();
  store.set(CANDIDATE_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
}

export async function getCandidateSession(): Promise<CandidateClaims | null> {
  const store = await cookies();
  return verifyCandidate(store.get(CANDIDATE_COOKIE)?.value);
}

export async function clearCandidateSession() {
  const store = await cookies();
  store.delete(CANDIDATE_COOKIE);
}
