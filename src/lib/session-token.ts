// Edge-safe JWT helpers (used by middleware and server code). Depends only on `jose`.
import { SignJWT, jwtVerify } from "jose";

export const STAFF_COOKIE = "cr_staff";
export const CANDIDATE_COOKIE = "cr_cand";

export type StaffRole = "SYSTEM_ADMIN" | "ASSESSMENT_ADMIN" | "HR" | "EVALUATOR";

export interface StaffClaims {
  sub: string; // user id
  role: StaffRole;
  name: string;
  email: string;
}

export interface CandidateClaims {
  sub: string; // candidate id
  aid: string; // attempt id
  nonce: string; // must equal Attempt.sessionNonce
}

const enc = (s: string) => new TextEncoder().encode(s);

function secret(name: "AUTH_SECRET" | "CANDIDATE_SECRET") {
  const v = process.env[name];
  if (!v || v.length < 32) throw new Error(`${name} is missing or too short`);
  return enc(v);
}

export async function signStaff(claims: StaffClaims, hours = 10) {
  return new SignJWT({ role: claims.role, name: claims.name, email: claims.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(`${hours}h`)
    .setAudience("staff")
    .sign(secret("AUTH_SECRET"));
}

export async function verifyStaff(token: string | undefined): Promise<StaffClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret("AUTH_SECRET"), { audience: "staff" });
    return {
      sub: String(payload.sub),
      role: payload.role as StaffRole,
      name: String(payload.name ?? ""),
      email: String(payload.email ?? ""),
    };
  } catch {
    return null;
  }
}

export async function signCandidate(claims: CandidateClaims, hours = 12) {
  return new SignJWT({ aid: claims.aid, nonce: claims.nonce })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(`${hours}h`)
    .setAudience("candidate")
    .sign(secret("CANDIDATE_SECRET"));
}

export async function verifyCandidate(token: string | undefined): Promise<CandidateClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret("CANDIDATE_SECRET"), { audience: "candidate" });
    return { sub: String(payload.sub), aid: String(payload.aid), nonce: String(payload.nonce) };
  } catch {
    return null;
  }
}
