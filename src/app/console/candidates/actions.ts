"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import type { ActionState } from "@/lib/action-state";
import { resolveSelection } from "@/lib/candidate-selection";

const decisionSchema = z.object({
  decision: z.enum(["UNDECIDED", "SELECTED", "CONDITIONALLY_SELECTED", "REJECTED", "ON_HOLD"]),
  comment: z.string().trim().max(2000).optional().default(""),
});

type Decision = z.infer<typeof decisionSchema>["decision"];

async function applyDecision(attemptId: string, candidateId: string, decision: Decision, comment: string): Promise<ActionState> {
  const user = await requireStaff("candidates.decide");
  const a = await prisma.attempt.findUnique({ where: { id: attemptId }, select: { hrDecision: true, state: true, recommendation: true } });
  if (!a) return { error: "Attempt not found." };
  if (decision !== "UNDECIDED" && decision !== "ON_HOLD" && a.state !== "EVALUATED")
    return { error: "Decision is available once evaluation is complete." };
  if (decision === "REJECTED" && comment.trim().length < 3) return { error: "Add a short reason for rejection." };

  await prisma.$transaction([
    prisma.attempt.update({ where: { id: attemptId }, data: { hrDecision: decision, hrDecisionBy: user.id, hrDecisionAt: new Date() } }),
    ...(comment.trim()
      ? [prisma.attemptNote.create({ data: { attemptId, authorId: user.id, body: `Decision: ${decision.replace(/_/g, " ").toLowerCase()} — ${comment.trim()}` } })]
      : []),
  ]);
  await audit({ type: "STAFF", id: user.id }, "hr.decision", { type: "Attempt", id: attemptId }, {
    from: a.hrDecision,
    to: decision,
    recommendation: a.recommendation,
    comment,
  });
  revalidatePath(`/console/candidates/${candidateId}`);
  revalidatePath("/console/candidates");
  revalidatePath("/console");
  return { ok: true, message: "Decision saved." };
}

/** Final recruitment decision — always made by an authorized human (SRD §5.9, §6). Form version. */
export async function setDecision(attemptId: string, candidateId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = decisionSchema.safeParse({ decision: fd.get("decision"), comment: fd.get("comment") ?? "" });
  if (!parsed.success) return { error: "Choose a valid decision." };
  return applyDecision(attemptId, candidateId, parsed.data.decision, parsed.data.comment);
}

/** Inline dropdown version (no form reset). */
export async function quickDecision(attemptId: string, candidateId: string, decision: string, comment: string): Promise<ActionState> {
  const parsed = decisionSchema.safeParse({ decision, comment });
  if (!parsed.success) return { error: "Choose a valid decision." };
  return applyDecision(attemptId, candidateId, parsed.data.decision, parsed.data.comment);
}

/** Bulk decision for checked candidates (candidate ids in "ids"). */
export async function bulkDecision(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireStaff("candidates.decide");
  const sel = await resolveSelection((k) => fd.get(k), (k) => fd.getAll(k), 2000);
  const ids = sel.ids;
  const parsed = decisionSchema.safeParse({ decision: fd.get("bulkDecision"), comment: fd.get("bulkComment") ?? "" });
  if (!ids.length) return { error: "Select at least one candidate." };
  if (sel.total > ids.length) return { error: `Too many candidates (${sel.total}). Narrow the filters to ${ids.length} or fewer.` };
  if (!parsed.success) return { error: "Choose a valid decision." };
  const attempts = await prisma.attempt.findMany({ where: { candidateId: { in: ids } }, select: { id: true, candidateId: true } });
  let ok = 0;
  let skipped = 0;
  for (const a of attempts) {
    const r = await applyDecision(a.id, a.candidateId, parsed.data.decision, parsed.data.comment);
    if (r.error) {
      if (r.error.includes("reason")) return r;
      skipped++;
    } else ok++;
  }
  return { ok: true, message: `${ok} updated${skipped ? `, ${skipped} skipped (evaluation not complete)` : ""}.` };
}

export async function addNote(attemptId: string, candidateId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff("candidates.view");
  const body = String(fd.get("body") ?? "").trim();
  if (body.length < 2) return { error: "Note is empty." };
  await prisma.attemptNote.create({ data: { attemptId, authorId: user.id, body: body.slice(0, 4000) } });
  await audit({ type: "STAFF", id: user.id }, "hr.note", { type: "Attempt", id: attemptId });
  revalidatePath(`/console/candidates/${candidateId}`);
  return { ok: true };
}

// ─── Delete candidates (System admin) ──────────────────────────────────

async function removeCandidates(ids: string[], actorId: string) {
  const rows = await prisma.candidate.findMany({ where: { id: { in: ids } }, select: { id: true, fullName: true, candidateCode: true, driveId: true } });
  if (!rows.length) return 0;
  await prisma.$transaction([
    // attempt questions, reviews and notes cascade from the attempt
    prisma.attempt.deleteMany({ where: { candidateId: { in: rows.map((r) => r.id) } } }),
    prisma.candidate.deleteMany({ where: { id: { in: rows.map((r) => r.id) } } }),
  ]);
  for (const r of rows)
    await audit({ type: "STAFF", id: actorId }, "candidate.deleted", { type: "Candidate", id: r.id }, { name: r.fullName, code: r.candidateCode, driveId: r.driveId });
  revalidatePath("/console/candidates");
  revalidatePath("/console");
  return rows.length;
}

export async function bulkDeleteCandidates(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff("candidates.delete");
  const sel = await resolveSelection((k) => fd.get(k), (k) => fd.getAll(k), 2000);
  const ids = sel.ids;
  if (!ids.length) return { error: "Select at least one candidate." };
  if (sel.total > ids.length) return { error: `Too many candidates (${sel.total}). Narrow the filters to ${ids.length} or fewer.` };
  const n = await removeCandidates(ids, user.id);
  return { ok: true, message: `${n} candidate(s) deleted.` };
}

export async function deleteCandidate(id: string) {
  const user = await requireStaff("candidates.delete");
  const c = await prisma.candidate.findUnique({ where: { id }, select: { driveId: true } });
  await removeCandidates([id], user.id);
  redirect(c ? `/console/candidates?drive=${c.driveId}` : "/console/candidates");
}

/** Delete one candidate from a list/dashboard without leaving the page. */
export async function deleteCandidateQuick(id: string) {
  const user = await requireStaff("candidates.delete");
  await removeCandidates([id], user.id);
}
