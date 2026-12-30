"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { CAMPUS_STATUSES } from "@/lib/campus-request";

/**
 * Change the follow-up status and the private note of a campus request.
 * Saving a note on a request that is still "New" (and whose status the admin did not change) means the
 * team has contacted the college, so it becomes "Contacted" automatically.
 */
export async function updateCampusRequest(id: string, fd: FormData) {
  const user = await requireStaff("drives.manage");
  const status = String(fd.get("status") ?? "");
  const note = String(fd.get("adminNote") ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, 2000);
  if (!CAMPUS_STATUSES.some((s) => s.value === status)) return;
  const before = await prisma.campusRequest.findUnique({
    where: { id },
    select: { status: true, adminNote: true },
  });
  if (!before) return;
  let next = status;
  if (
    before.status === "NEW" &&
    status === "NEW" &&
    note &&
    note !== (before.adminNote ?? "")
  )
    next = "CONTACTED";
  await prisma.campusRequest.update({
    where: { id },
    data: { status: next, adminNote: note || null },
  });
  // "Not accepted" → the coordinator is told by e-mail (once; the private note is never sent).
  if (next === "DECLINED" && before.status !== "DECLINED") await mailDeclined(id, "request");
  await audit(
    { type: "STAFF", id: user.id },
    "campus_request.updated",
    { type: "CampusRequest", id },
    { from: before.status, to: next },
  );
  revalidatePath("/console/campus-requests");
}

/** E-mail the coordinator that the request was not accepted / the drive was cancelled. */
async function mailDeclined(id: string, kind: "request" | "drive", driveName?: string | null) {
  const r = await prisma.campusRequest.findUnique({
    where: { id },
    select: { id: true, email: true, coordinatorName: true, collegeName: true },
  });
  if (!r) return;
  const { queueCampusDeclinedMail } = await import("@/lib/mail/notify");
  await queueCampusDeclinedMail({
    to: r.email,
    coordinatorName: r.coordinatorName,
    collegeName: r.collegeName,
    reference: r.id.slice(-6).toUpperCase(),
    kind,
    driveName: driveName ?? null,
  });
}

export async function deleteCampusRequest(id: string) {
  const user = await requireStaff("drives.manage");
  const r = await prisma.campusRequest.findUnique({
    where: { id },
    select: { collegeName: true, status: true, driveId: true },
  });
  if (!r) return;
  // Deleting a request that never got a drive = it was not accepted: tell the college before the row goes.
  // (Already "Not accepted" → mail went out then. Closed / scheduled → nothing to decline.)
  if (!r.driveId && (r.status === "NEW" || r.status === "CONTACTED")) await mailDeclined(id, "request");
  await prisma.campusRequest.delete({ where: { id } });
  await audit(
    { type: "STAFF", id: user.id },
    "campus_request.deleted",
    { type: "CampusRequest", id },
    { college: r.collegeName },
  );
  revalidatePath("/console/campus-requests");
}

/** Send the coordinator the drive link, dates and roles again (works only while the drive is open). */
export async function resendCampusDriveMail(id: string) {
  const user = await requireStaff("drives.manage");
  const r = await prisma.campusRequest.findUnique({ where: { id }, select: { drive: { select: { status: true } } } });
  if (!r?.drive || r.drive.status !== "OPEN") return;
  const { queueCampusDriveLiveResend } = await import("@/lib/mail/notify");
  const { mailConfigured } = await import("@/lib/mail/mailer");
  if (!mailConfigured()) return;
  await queueCampusDriveLiveResend(id);
  await audit({ type: "STAFF", id: user.id }, "campus_request.drive_mail_resent", { type: "CampusRequest", id });
  revalidatePath("/console/campus-requests");
}

/** Send the "request received" confirmation to the coordinator again. */
export async function resendCampusAckMail(id: string) {
  const user = await requireStaff("drives.manage");
  const { queueCampusAckResend } = await import("@/lib/mail/notify");
  const { mailConfigured } = await import("@/lib/mail/mailer");
  if (!mailConfigured() || !(await prisma.campusRequest.findUnique({ where: { id }, select: { id: true } }))) return;
  await queueCampusAckResend(id);
  await audit({ type: "STAFF", id: user.id }, "campus_request.ack_mail_resent", { type: "CampusRequest", id });
  revalidatePath("/console/campus-requests");
}
