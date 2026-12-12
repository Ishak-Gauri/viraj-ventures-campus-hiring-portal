import "server-only";
import type { Prisma, StaffRole } from "@prisma/client";
import { prisma } from "@/lib/db";

/** Who did it: one option per staff role, plus students and the system itself. */
export const ACTOR_OPTIONS: { value: string; label: string }[] = [
  { value: "role:SYSTEM_ADMIN", label: "System Admin" },
  { value: "role:ASSESSMENT_ADMIN", label: "Assessment Admin (test papers)" },
  { value: "role:HR", label: "HR / Recruiter" },
  { value: "role:EVALUATOR", label: "Evaluator" },
  { value: "CANDIDATE", label: "Students" },
  { value: "SYSTEM", label: "System (automatic)" },
];
const ROLES: StaffRole[] = ["SYSTEM_ADMIN", "ASSESSMENT_ADMIN", "HR", "EVALUATOR"];

export interface AuditFilter {
  action?: string;
  actor?: string;
  target?: string;
}

/** Turn the filter into a query. A staff role becomes "entries by any user with that role". */
export async function auditWhere(f: AuditFilter): Promise<Prisma.AuditLogWhereInput> {
  const action = (f.action ?? "").trim().slice(0, 100);
  const target = (f.target ?? "").trim().slice(0, 100);
  const actor = f.actor ?? "";
  let actorWhere: Prisma.AuditLogWhereInput = {};
  if (actor === "CANDIDATE" || actor === "SYSTEM") actorWhere = { actorType: actor };
  else if (actor === "STAFF") actorWhere = { actorType: "STAFF" };
  else if (actor.startsWith("role:") && ROLES.includes(actor.slice(5) as StaffRole)) {
    const ids = (await prisma.user.findMany({ where: { role: actor.slice(5) as StaffRole }, select: { id: true } })).map((u) => u.id);
    actorWhere = { actorType: "STAFF", actorId: { in: ids } };
  }
  return {
    ...(action ? { action: { startsWith: action } } : {}),
    ...actorWhere,
    ...(target ? { targetId: target } : {}),
  };
}

export const hasFilter = (f: AuditFilter) => !!((f.action ?? "").trim() || f.actor || (f.target ?? "").trim());
