"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";

/**
 * Delete AI usage events from the log. Totals, "spent today/this month" and budget checks are
 * worked out from this log, so deleted events no longer count. Calls still running (RESERVED)
 * are never deleted, so the budget lock keeps working.
 */
async function removeEvents(ids: string[]) {
  const user = await requireStaff("ai.usage.view");
  const clean = [...new Set(ids.map(String).filter((s) => s && s.length <= 40))].slice(0, 500);
  if (!clean.length) return;
  const rows = await prisma.aiUsage.findMany({
    where: { id: { in: clean }, status: { not: "RESERVED" } },
    select: { id: true, operation: true, status: true, costUsd: true },
  });
  if (!rows.length) return;
  await prisma.aiUsage.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } });
  await audit({ type: "STAFF", id: user.id }, "ai_usage.deleted", rows.length === 1 ? { type: "AiUsage", id: rows[0].id } : null, {
    count: rows.length,
    ids: rows.slice(0, 50).map((r) => r.id),
    costUsd: Number(rows.reduce((a, r) => a + r.costUsd, 0).toFixed(6)),
  });
  revalidatePath("/console/ai-usage");
}

export async function deleteAiEvent(id: string) {
  await removeEvents([id]);
}

export async function deleteAiEvents(fd: FormData) {
  await removeEvents(fd.getAll("ids").map(String));
}
