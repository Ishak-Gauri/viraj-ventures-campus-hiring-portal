"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { deleteDrive, deleteDriveWithCandidates, deleteRole, setDriveStatus } from "../../drives/actions";
import { deleteQuestions } from "../actions";

const PATH = "/console/questions/by-drive";
const LOCKED = ["PUBLISHED", "ACTIVE", "CLOSED"] as const;

function refresh() {
  revalidatePath(PATH, "layout");
  revalidatePath("/console/questions");
  revalidatePath("/console/drives");
  revalidatePath("/console/reports");
}

/** Active = approved (can be picked for tests). Inactive = archived (hidden from new tests). */
export async function setQuestionActive(id: string, active: boolean) {
  const user = await requireStaff("questions.manage");
  if (!active) {
    const live = await prisma.sectionQuestion.count({ where: { questionId: id, section: { assessment: { status: { in: [...LOCKED] } } } } });
    if (live) return; // in a published test — the button is hidden in that case
  }
  await prisma.question.update({
    where: { id },
    data: active ? { status: "APPROVED", approvedById: user.id, approvedAt: new Date() } : { status: "ARCHIVED" },
  });
  await audit({ type: "STAFF", id: user.id }, active ? "question.activated" : "question.deactivated", { type: "Question", id });
  refresh();
}

/** Take a question out of one section's pool (only for tests that are not published yet). */
export async function removeFromSection(assessmentId: string, sectionId: string, questionId: string) {
  const user = await requireStaff("assessments.manage");
  const a = await prisma.assessment.findUniqueOrThrow({ where: { id: assessmentId }, select: { status: true } });
  if ((LOCKED as readonly string[]).includes(a.status)) return;
  await prisma.sectionQuestion.deleteMany({ where: { sectionId, questionId } });
  await audit({ type: "STAFF", id: user.id }, "assessment.pool_removed", { type: "Assessment", id: assessmentId }, { sectionId, questionId });
  refresh();
  revalidatePath(`/console/assessments/${assessmentId}`);
}

/** Delete a question (if it was never used in a test; otherwise it is made inactive). */
export async function deleteOneQuestion(id: string) {
  await deleteQuestions([id]);
  refresh();
}

export async function driveSetStatus(id: string, status: "OPEN" | "CLOSED") {
  await setDriveStatus(id, status);
  refresh();
}

export async function driveRemoveRole(driveId: string, roleId: string) {
  await deleteRole(driveId, roleId);
  refresh();
}

export async function driveDelete(id: string, withCandidates: boolean) {
  if (withCandidates) await deleteDriveWithCandidates(id);
  else await deleteDrive(id);
  refresh();
}
