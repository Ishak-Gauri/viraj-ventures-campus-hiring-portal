"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { auditWhere, hasFilter } from "@/lib/audit-filter";

const filterFrom = (fd: FormData) => ({
  action: String(fd.get("f_action") ?? ""),
  actor: String(fd.get("f_actor") ?? ""),
  target: String(fd.get("f_target") ?? ""),
});

/** Delete the ticked rows. */
export async function deleteAuditRows(fd: FormData) {
  const user = await requireStaff("audit.manage");
  const ids = fd.getAll("ids").map(String).filter(Boolean);
  if (!ids.length) return;
  const { count } = await prisma.auditLog.deleteMany({ where: { id: { in: ids } } });
  await audit({ type: "STAFF", id: user.id }, "audit.purged", null, { mode: "selected", count });
  revalidatePath("/console/audit");
}

/**
 * Delete every row matching the current filters. With no filter this clears the WHOLE log and leaves it
 * empty (no "audit.purged" row is written; the clear is printed to the server log instead).
 */
export async function deleteAuditMatching(fd: FormData) {
  const user = await requireStaff("audit.manage");
  const f = filterFrom(fd);
  const where = await auditWhere(f);
  const { count } = await prisma.auditLog.deleteMany({ where });
  if (hasFilter(f)) {
    await audit({ type: "STAFF", id: user.id }, "audit.purged", null, { mode: "filter", filter: f, count });
  } else {
    console.info(`[audit] entire log cleared by ${user.email} (${user.id}): ${count} entries`);
  }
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
