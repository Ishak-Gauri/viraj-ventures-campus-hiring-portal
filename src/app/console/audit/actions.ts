"use server";

import { revalidatePath } from "next/cache";
import type { ActorType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";

function whereFrom(fd: FormData): Prisma.AuditLogWhereInput {
  const action = String(fd.get("f_action") ?? "").trim();
  const actor = String(fd.get("f_actor") ?? "");
  const target = String(fd.get("f_target") ?? "").trim();
  return {
    ...(action ? { action: { startsWith: action } } : {}),
    ...(["STAFF", "CANDIDATE", "SYSTEM"].includes(actor) ? { actorType: actor as ActorType } : {}),
    ...(target ? { targetId: target } : {}),
  };
}

/** Delete the ticked rows. */
export async function deleteAuditRows(fd: FormData) {
  const user = await requireStaff("audit.manage");
  const ids = fd.getAll("ids").map(String).filter(Boolean);
  if (!ids.length) return;
  const { count } = await prisma.auditLog.deleteMany({ where: { id: { in: ids } } });
  await audit({ type: "STAFF", id: user.id }, "audit.purged", null, { mode: "selected", count });
  revalidatePath("/console/audit");
}

/** Delete every row matching the current filters (all rows if no filter). */
export async function deleteAuditMatching(fd: FormData) {
  const user = await requireStaff("audit.manage");
  const where = whereFrom(fd);
  const { count } = await prisma.auditLog.deleteMany({ where });
  await audit({ type: "STAFF", id: user.id }, "audit.purged", null, { mode: "filter", filter: JSON.parse(JSON.stringify(where)), count });
  revalidatePath("/console/audit");
}

/** Delete rows older than N days. */
export async function purgeAuditOlderThan(fd: FormData) {
  const user = await requireStaff("audit.manage");
  const days = Math.max(0, Math.min(3650, Number(fd.get("days") ?? 90) || 0));
  const before = new Date(Date.now() - days * 86_400_000);
  const { count } = await prisma.auditLog.deleteMany({ where: { createdAt: { lt: before } } });
  await audit({ type: "STAFF", id: user.id }, "audit.purged", null, { mode: "older_than", days, count });
  revalidatePath("/console/audit");
}
