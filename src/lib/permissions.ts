import type { StaffRole } from "./session-token";

/** Role → permission matrix (SRD §3). Least privilege by default. */
export const PERMISSIONS = {
  "dashboard.view": ["SYSTEM_ADMIN", "ASSESSMENT_ADMIN", "HR"],
  "drives.manage": ["SYSTEM_ADMIN", "ASSESSMENT_ADMIN"],
  "assessments.manage": ["SYSTEM_ADMIN", "ASSESSMENT_ADMIN"],
  "questions.manage": ["SYSTEM_ADMIN", "ASSESSMENT_ADMIN"],
  "questions.generate": ["SYSTEM_ADMIN", "ASSESSMENT_ADMIN"],
  "banks.manage": ["SYSTEM_ADMIN", "ASSESSMENT_ADMIN"],
  "candidates.view": ["SYSTEM_ADMIN", "HR"],
  "candidates.decide": ["SYSTEM_ADMIN", "HR"],
  "candidates.export": ["SYSTEM_ADMIN", "HR"],
  "scores.review": ["SYSTEM_ADMIN", "HR", "EVALUATOR"],
  "links.view": ["SYSTEM_ADMIN", "ASSESSMENT_ADMIN", "HR"],
  "settings.manage": ["SYSTEM_ADMIN"],
  "users.manage": ["SYSTEM_ADMIN"],
  "candidates.delete": ["SYSTEM_ADMIN"],
  "audit.manage": ["SYSTEM_ADMIN"],
  "audit.view": ["SYSTEM_ADMIN"],
  "ai.usage.view": ["SYSTEM_ADMIN"],
} as const satisfies Record<string, readonly StaffRole[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: StaffRole | undefined | null, perm: Permission): boolean {
  if (!role) return false;
  return (PERMISSIONS[perm] as readonly StaffRole[]).includes(role);
}

export const ROLE_LABELS: Record<StaffRole, string> = {
  SYSTEM_ADMIN: "System Admin",
  ASSESSMENT_ADMIN: "Assessment Admin",
  HR: "HR / Recruiter",
  EVALUATOR: "Evaluator",
};

/** Landing page after login, by role. */
export function homeFor(role: StaffRole): string {
  if (role === "EVALUATOR") return "/console/review";
  return "/console";
}
