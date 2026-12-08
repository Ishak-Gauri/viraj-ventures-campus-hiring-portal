"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { CAMPUS_STATUSES } from "@/lib/campus-request";

/** Change the follow-up status and the private note of a campus request. */
export async function updateCampusRequest(id: string, fd: FormData) {
  const user = await requireStaff("drives.manage");
  const status = String(fd.get("status") ?? "");
  const note = String(fd.get("adminNote") ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 2000);
  if (!CAMPUS_STATUSES.some((s) => s.value === status)) return;
  const before = await prisma.campusRequest.findUnique({ where: { id }, select: { status: true } });
  if (!before) return;
  await prisma.campusRequest.update({ where: { id }, data: { status, adminNote: note || null } });
  await audit({ type: "STAFF", id: user.id }, "campus_request.updated", { type: "CampusRequest", id }, { from: before.status, to: status });
  revalidatePath("/console/campus-requests");
}

export async function deleteCampusRequest(id: string) {
  const user = await requireStaff("drives.manage");
  const r = await prisma.campusRequest.findUnique({ where: { id }, select: { collegeName: true } });
  if (!r) return;
  await prisma.campusRequest.delete({ where: { id } });
  await audit({ type: "STAFF", id: user.id }, "campus_request.deleted", { type: "CampusRequest", id }, { college: r.collegeName });
  revalidatePath("/console/campus-requests");
}
