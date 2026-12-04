// Candidate attempt lifecycle: start → autosave → submit (SRD §5.1).
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { SQL_NOW } from "./sql-time";
import { env } from "./env";
import { enqueue } from "./jobs";
import { loadBlueprint, toSnapshot } from "./blueprint";
import { buildQuestionSet } from "./randomize";
import type { CandidateQuestionView, QuestionOption, QuestionSnapshot } from "./types";

export class AttemptError extends Error {
  constructor(
    public code:
      | "NOT_FOUND"
      | "SESSION_REPLACED"
      | "ALREADY_SUBMITTED"
      | "DRIVE_CLOSED"
      | "NOT_STARTED_YET"
      | "ASSESSMENT_UNAVAILABLE"
      | "EXPIRED",
    message: string,
    public status = 409,
  ) {
    super(message);
  }
}

export function newNonce() {
  return randomUUID();
}

/** Start (or re-enter) an attempt. Idempotent and safe under concurrent clicks. */
export async function startAttempt(attemptId: string, nonce: string) {
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    include: { candidate: { include: { drive: true } }, assessment: true },
  });
  if (!attempt) throw new AttemptError("NOT_FOUND", "Assessment session not found", 404);
  if (attempt.sessionNonce !== nonce) throw new AttemptError("SESSION_REPLACED", "This session was opened on another device.");
  if (attempt.state === "IN_PROGRESS") return attempt;
  if (attempt.state !== "REGISTERED") throw new AttemptError("ALREADY_SUBMITTED", "This assessment has already been submitted.");

  const drive = attempt.candidate.drive;
  const now = new Date();
  if (drive.status !== "OPEN") throw new AttemptError("DRIVE_CLOSED", "This recruitment drive is not open.");
  if (drive.startsAt && now < drive.startsAt) throw new AttemptError("NOT_STARTED_YET", "The assessment window has not opened yet.");
  if (drive.endsAt && now >= drive.endsAt) throw new AttemptError("DRIVE_CLOSED", "The assessment window has closed.");
  if (!["PUBLISHED", "ACTIVE"].includes(attempt.assessment.status))
    throw new AttemptError("ASSESSMENT_UNAVAILABLE", "The assessment is not available.");

  const bp = await loadBlueprint(attempt.assessmentId);
  const sectionById = new Map(bp.sections.map((s) => [s.id, s]));
  const set = buildQuestionSet(
    bp.sections.map((s) => ({ ...s, pool: s.pool.map((q) => ({ ...q, options: (q.options as unknown as QuestionOption[] | null) ?? [] })) })),
    { seed: attempt.id, shuffleQuestions: bp.shuffleQuestions, shuffleOptions: bp.shuffleOptions },
  );

  // Every candidate gets the full test time shown on the drive page. The drive's end time only
  // stops NEW starts (checked above) — it never shortens a test that has already started.
  const expiresAt = new Date(now.getTime() + bp.durationMinutes * 60_000);

  return prisma.$transaction(
    async (tx) => {
      // Row lock: concurrent "Start" requests serialize here.
      const locked = await tx.$queryRaw<{ state: string }[]>`
        SELECT state FROM "Attempt" WHERE id = ${attemptId} FOR UPDATE`;
      if (locked[0]?.state !== "REGISTERED") {
        return tx.attempt.findUniqueOrThrow({ where: { id: attemptId } });
      }
      await tx.attemptQuestion.createMany({
        data: set.map((a, i) => ({
          attemptId,
          questionId: a.question.id,
          sectionId: a.sectionId,
          position: i + 1,
          optionOrder: a.optionOrder,
          snapshot: toSnapshot(a.question, sectionById.get(a.sectionId)!) as unknown as Prisma.InputJsonValue,
          answerOptionIds: [],
          aiStrengths: [],
          aiMissing: [],
          aiFlags: [],
        })),
      });
      return tx.attempt.update({
        where: { id: attemptId },
        data: {
          state: "IN_PROGRESS",
          instructionsAckAt: now,
          startedAt: now,
          expiresAt,
          assessmentVersion: bp.version,
          lastSeenAt: now,
        },
      });
    },
    { timeout: 20_000 },
  );
}

/** Candidate-safe view of the assigned questions + responses. */
export async function getAttemptView(attemptId: string) {
  const attempt = await prisma.attempt.findUnique({
    where: { id: attemptId },
    select: {
      id: true,
      state: true,
      sessionNonce: true,
      startedAt: true,
      expiresAt: true,
      candidate: { select: { fullName: true, rollNumber: true, candidateCode: true, drive: { select: { name: true } } } },
      assessment: { select: { title: true } },
      questions: {
        orderBy: { position: "asc" },
        select: {
          id: true,
          position: true,
          sectionId: true,
          snapshot: true,
          optionOrder: true,
          answerOptionIds: true,
          answerText: true,
          status: true,
          markedForReview: true,
          saveSeq: true,
        },
      },
    },
  });
  if (!attempt) return null;

  const questions: CandidateQuestionView[] = attempt.questions.map((row) => {
    const s = row.snapshot as unknown as QuestionSnapshot;
    const byId = new Map(s.options.map((o) => [o.id, o]));
    const ordered = row.optionOrder.length ? row.optionOrder.map((id) => byId.get(id)!).filter(Boolean) : s.options;
    return {
      id: row.id,
      position: row.position,
      sectionId: row.sectionId,
      sectionTitle: s.sectionTitle,
      type: s.type,
      stem: s.stem,
      options: ordered.map((o) => ({ id: o.id, text: o.text })),
      marks: s.marks,
      negativeMarks: s.negativeMarks,
      minWords: s.minWords ?? null,
      maxWords: s.maxWords ?? null,
      answerOptionIds: row.answerOptionIds,
      answerText: row.answerText ?? "",
      status: row.status,
      markedForReview: row.markedForReview,
      saveSeq: row.saveSeq,
    };
  });

  return {
    attemptId: attempt.id,
    state: attempt.state,
    nonce: attempt.sessionNonce,
    candidateName: attempt.candidate.fullName,
    rollNumber: attempt.candidate.rollNumber,
    candidateCode: attempt.candidate.candidateCode ?? "",
    driveName: attempt.candidate.drive.name,
    assessmentTitle: attempt.assessment.title,
    startedAt: attempt.startedAt?.toISOString() ?? null,
    expiresAt: attempt.expiresAt?.toISOString() ?? null,
    serverNow: new Date().toISOString(),
    questions,
  };
}

export interface SaveItem {
  id: string;
  answerOptionIds?: string[];
  answerText?: string;
  markedForReview?: boolean;
  visited?: boolean;
  seq: number;
}

/**
 * Autosave. Each item is ONE conditional UPDATE that also enforces, in SQL:
 * attempt in progress, same session, timer not expired (+grace), and newer sequence.
 */
export async function saveResponses(attemptId: string, nonce: string, items: SaveItem[]) {
  const grace = env().SUBMIT_GRACE_SECONDS;
  const saved: string[] = [];
  const skipped: string[] = [];

  for (const it of items) {
    const opts = it.answerOptionIds ? [...new Set(it.answerOptionIds)].slice(0, 8) : null;
    const text = it.answerText ?? null;
    const marked = it.markedForReview ?? null;
    const n = await prisma.$executeRaw`
      UPDATE "AttemptQuestion" AS aq SET
        "answerOptionIds" = COALESCE(${opts}::text[], aq."answerOptionIds"),
        "answerText"      = COALESCE(${text}::text, aq."answerText"),
        "markedForReview" = COALESCE(${marked}::boolean, aq."markedForReview"),
        status = (CASE
          WHEN cardinality(COALESCE(${opts}::text[], aq."answerOptionIds")) > 0
            OR length(btrim(COALESCE(${text}::text, aq."answerText", ''))) > 0
          THEN 'ANSWERED' ELSE 'NOT_ANSWERED' END)::"ResponseStatus",
        "saveSeq" = ${it.seq}::int,
        "savedAt" = ${SQL_NOW}
      FROM "Attempt" AS a
      WHERE aq.id = ${it.id}
        AND aq."attemptId" = ${attemptId}
        AND a.id = aq."attemptId"
        AND a.state = 'IN_PROGRESS'
        AND a."sessionNonce" = ${nonce}
        AND a."expiresAt" + make_interval(secs => ${grace}::double precision) > ${SQL_NOW}
        AND aq."saveSeq" < ${it.seq}::int`;
    (n > 0 ? saved : skipped).push(it.id);
  }

  if (skipped.length) {
    // Distinguish harmless stale writes from a closed session.
    const a = await prisma.attempt.findUnique({
      where: { id: attemptId },
      select: { state: true, sessionNonce: true, expiresAt: true },
    });
    if (!a) throw new AttemptError("NOT_FOUND", "Session not found", 404);
    if (a.sessionNonce !== nonce) throw new AttemptError("SESSION_REPLACED", "This session was opened on another device.");
    if (a.state !== "IN_PROGRESS") throw new AttemptError("ALREADY_SUBMITTED", "This assessment has already been submitted.");
    if (a.expiresAt && a.expiresAt.getTime() + grace * 1000 < Date.now())
      throw new AttemptError("EXPIRED", "Time is up. Your saved responses have been submitted.");
  }
  return { saved, skipped };
}

/**
 * Submit exactly once (duplicate-submission safe). `nonce` = null for server-side timer sweeps.
 * Returns true if this call performed the submission.
 */
export async function submitAttempt(
  attemptId: string,
  nonce: string | null,
  reason: "CANDIDATE" | "TIMER_CLIENT" | "TIMER_SERVER" | "TAB_SWITCH",
): Promise<boolean> {
  const nonceCheck = nonce ? Prisma.sql`AND "sessionNonce" = ${nonce}` : Prisma.empty;
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    UPDATE "Attempt" SET
      state = 'SUBMITTED',
      "submittedAt" = ${SQL_NOW},
      "submitReason" = ${reason}::"SubmitReason",
      "timeTakenSec" = GREATEST(0, EXTRACT(EPOCH FROM (LEAST(${SQL_NOW}, "expiresAt") - "startedAt")))::int,
      "updatedAt" = ${SQL_NOW}
    WHERE id = ${attemptId} AND state = 'IN_PROGRESS' ${nonceCheck}
    RETURNING id`;
  if (rows.length === 0) return false;
  await enqueue("attempt.score", { attemptId }, { dedupeKey: `score:${attemptId}` });
  return true;
}

/** Server-authoritative timer: submit attempts whose time (+grace) ran out. Called by the worker. */
export async function sweepExpiredAttempts(batch = 500): Promise<number> {
  const grace = env().SUBMIT_GRACE_SECONDS;
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    UPDATE "Attempt" SET
      state = 'SUBMITTED',
      "submittedAt" = ${SQL_NOW},
      "submitReason" = 'TIMER_SERVER',
      "timeTakenSec" = GREATEST(0, EXTRACT(EPOCH FROM ("expiresAt" - "startedAt")))::int,
      "updatedAt" = ${SQL_NOW}
    WHERE id IN (
      SELECT id FROM "Attempt"
      WHERE state = 'IN_PROGRESS' AND "expiresAt" + make_interval(secs => ${grace}::double precision) < ${SQL_NOW}
      LIMIT ${batch}::int
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id`;
  for (const r of rows) await enqueue("attempt.score", { attemptId: r.id }, { dedupeKey: `score:${r.id}` });
  return rows.length;
}

/**
 * Tab-switch / window-leave violation. Increments the counter in one statement and
 * returns the new count (0 = attempt not active for this session).
 */
export async function recordViolation(attemptId: string, nonce: string): Promise<number> {
  const rows = await prisma.$queryRaw<{ tabSwitchCount: number }[]>`
    UPDATE "Attempt" SET "tabSwitchCount" = "tabSwitchCount" + 1, "updatedAt" = ${SQL_NOW}
    WHERE id = ${attemptId} AND state = 'IN_PROGRESS' AND "sessionNonce" = ${nonce}
    RETURNING "tabSwitchCount"`;
  return rows[0]?.tabSwitchCount ?? 0;
}

/** Heartbeat from an open test page. Returns false when the attempt is no longer active here. */
export async function touchAttempt(attemptId: string, nonce: string): Promise<boolean> {
  const n = await prisma.$executeRaw`
    UPDATE "Attempt" SET "lastSeenAt" = ${SQL_NOW}
    WHERE id = ${attemptId} AND state = 'IN_PROGRESS' AND "sessionNonce" = ${nonce}`;
  return n > 0;
}
