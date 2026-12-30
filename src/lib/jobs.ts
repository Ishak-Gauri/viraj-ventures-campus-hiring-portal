// Postgres-backed durable job queue using FOR UPDATE SKIP LOCKED.
// Many worker processes can poll concurrently without double-processing a job.
import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { SQL_NOW } from "./sql-time";

export type JobPayloads = {
  "attempt.score": { attemptId: string };
  "answer.evaluate": { attemptQuestionId: string };
  "attempt.aggregate": { attemptId: string };
  "mail.registered": { candidateId: string };
  "mail.submitted": { attemptId: string };
  "mail.result": { attemptId: string };
  "mail.driveReport": { driveId: string; to: string[] };
  "mail.campusRequest": { requestId: string; who: "team" | "coordinator" };
  "mail.campusDriveLive": { requestId: string; resend?: boolean };
  /** Self-contained: the request or drive may already be deleted when the worker sends it. */
  "mail.campusDeclined": {
    to: string;
    coordinatorName: string;
    collegeName: string;
    reference: string;
    kind: "request" | "drive";
    driveName?: string | null;
  };
};
export type JobType = keyof JobPayloads;

export async function enqueue<T extends JobType>(
  type: T,
  payload: JobPayloads[T],
  opts: { dedupeKey?: string; runAt?: Date; maxAttempts?: number; tx?: Prisma.TransactionClient } = {},
) {
  const client = opts.tx ?? prisma;
  await client.job.createMany({
    data: [
      {
        type,
        payload: payload as unknown as Prisma.InputJsonValue,
        dedupeKey: opts.dedupeKey ?? null,
        runAt: opts.runAt ?? new Date(),
        maxAttempts: opts.maxAttempts ?? 5,
      },
    ],
    skipDuplicates: true,
  });
}

export interface ClaimedJob {
  id: string;
  type: JobType;
  payload: unknown;
  attempts: number;
  maxAttempts: number;
}

export async function claimJobs(workerId: string, limit: number): Promise<ClaimedJob[]> {
  return prisma.$queryRaw<ClaimedJob[]>`
    UPDATE "Job" SET status = 'RUNNING', "lockedAt" = ${SQL_NOW}, "lockedBy" = ${workerId},
           attempts = attempts + 1, "updatedAt" = ${SQL_NOW}
    WHERE id IN (
      SELECT id FROM "Job"
      WHERE status = 'QUEUED' AND "runAt" <= ${SQL_NOW}
      ORDER BY "runAt"
      LIMIT ${limit}::int
      FOR UPDATE SKIP LOCKED
    )
    RETURNING id, type, payload, attempts, "maxAttempts"`;
}

export async function completeJob(id: string) {
  await prisma.job.update({ where: { id }, data: { status: "DONE", lockedAt: null, lastError: null } });
}

export async function failJob(job: ClaimedJob, err: unknown) {
  const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const final = job.attempts >= job.maxAttempts;
  const backoffMs = Math.min(10 * 60_000, 5_000 * 2 ** (job.attempts - 1));
  await prisma.job.update({
    where: { id: job.id },
    data: {
      status: final ? "FAILED" : "QUEUED",
      runAt: new Date(Date.now() + backoffMs),
      lockedAt: null,
      lockedBy: null,
      lastError: message.slice(0, 2000),
    },
  });
  return final;
}

/** Re-queue jobs whose worker died mid-run. */
export async function recoverStaleJobs(olderThanMinutes = 10) {
  return prisma.$executeRaw`
    UPDATE "Job" SET status = 'QUEUED', "lockedAt" = NULL, "lockedBy" = NULL, "updatedAt" = ${SQL_NOW}
    WHERE status = 'RUNNING' AND "lockedAt" < ${SQL_NOW} - make_interval(mins => ${olderThanMinutes}::int)`;
}

/** Remove finished jobs after N days to keep the table small. */
export async function pruneJobs(days = 7) {
  return prisma.$executeRaw`
    DELETE FROM "Job" WHERE status = 'DONE' AND "updatedAt" < ${SQL_NOW} - make_interval(days => ${days}::int)`;
}