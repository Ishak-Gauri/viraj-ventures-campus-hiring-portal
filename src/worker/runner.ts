/**
 * Background worker loops: objective scoring, AI evaluation, aggregation,
 * server-side timer enforcement (auto-submit) and queue housekeeping.
 * Started either as its own process (src/worker/index.ts) or inside the
 * Next.js server (src/instrumentation.ts, when RUN_WORKER_IN_APP=true).
 */
import { hostname } from "node:os";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { claimJobs, completeJob, failJob, pruneJobs, recoverStaleJobs, type ClaimedJob, type JobPayloads } from "@/lib/jobs";
import { aggregateAttempt, evaluateAnswer, scoreAttempt } from "@/lib/evaluation-service";
import { sweepExpiredAttempts } from "@/lib/attempt-service";
import { createLimiter } from "@/lib/ai/openai";
import { sendCampusDeclinedMail, sendCampusDriveLiveMail, sendCampusRequestMail, sendDriveReportMail, sendRegistrationMail, sendResultMail, sendSubmissionMail } from "@/lib/mail/notify";


let started = false;

export function startWorker({ embedded = false }: { embedded?: boolean } = {}) {
  if (started) return;
  started = true;
  const e = env();
  const workerId = `${hostname()}:${process.pid}`;
  const aiLimit = createLimiter(e.OPENAI_CONCURRENCY);
  let running = 0;
  let stopping = false;

  async function handle(job: ClaimedJob) {
    switch (job.type) {
      case "attempt.score":
        return scoreAttempt((job.payload as JobPayloads["attempt.score"]).attemptId);
      case "answer.evaluate":
        return aiLimit(() =>
          evaluateAnswer((job.payload as JobPayloads["answer.evaluate"]).attemptQuestionId, job.attempts >= job.maxAttempts),
        );
      case "attempt.aggregate":
        return aggregateAttempt((job.payload as JobPayloads["attempt.aggregate"]).attemptId);
      case "mail.registered":
        return sendRegistrationMail((job.payload as JobPayloads["mail.registered"]).candidateId);
      case "mail.submitted":
        return sendSubmissionMail((job.payload as JobPayloads["mail.submitted"]).attemptId);
      case "mail.result":
        return sendResultMail((job.payload as JobPayloads["mail.result"]).attemptId);
      case "mail.campusRequest": {
        const p = job.payload as JobPayloads["mail.campusRequest"];
        return sendCampusRequestMail(p.requestId, p.who);
      }
      case "mail.campusDriveLive": {
        const p = job.payload as JobPayloads["mail.campusDriveLive"];
        return sendCampusDriveLiveMail(p.requestId, !!p.resend);
      }
      case "mail.campusDeclined":
        return sendCampusDeclinedMail(job.payload as JobPayloads["mail.campusDeclined"]);
      case "mail.driveReport": {
        const p = job.payload as JobPayloads["mail.driveReport"];
        return sendDriveReportMail(p.driveId, p.to);
      }
      default:
        throw new Error(`Unknown job type: ${String(job.type)}`);
    }
  }

  async function run(job: ClaimedJob) {
    running++;
    const t0 = Date.now();
    try {
      await handle(job);
      await completeJob(job.id);
      if (Date.now() - t0 > 5000) console.info(`[worker] ${job.type} ${job.id} done in ${Date.now() - t0}ms`);
    } catch (err) {
      const final = await failJob(job, err).catch(() => false);
      console.error(`[worker] ${job.type} ${job.id} attempt ${job.attempts}/${job.maxAttempts} failed${final ? " (final)" : ""}:`, err);
    } finally {
      running--;
    }
  }

  async function pollLoop() {
    while (!stopping) {
      const free = e.WORKER_CONCURRENCY - running;
      if (free > 0) {
        try {
          const jobs = await claimJobs(workerId, free);
          for (const j of jobs) void run(j);
          if (jobs.length === free) continue; // queue is busy — poll again immediately
        } catch (err) {
          console.error("[worker] poll error", err);
        }
      }
      await new Promise((r) => setTimeout(r, e.WORKER_POLL_MS));
    }
  }

  async function timerLoop() {
    while (!stopping) {
      try {
        const n = await sweepExpiredAttempts();
        if (n) console.info(`[worker] auto-submitted ${n} expired attempt(s)`);
      } catch (err) {
        console.error("[worker] sweep error", err);
      }
      await new Promise((r) => setTimeout(r, 15_000));
    }
  }

  async function housekeepingLoop() {
    while (!stopping) {
      try {
        await recoverStaleJobs(10);
        await pruneJobs(7);
      } catch (err) {
        console.error("[worker] housekeeping error", err);
      }
      await new Promise((r) => setTimeout(r, 5 * 60_000));
    }
  }


  async function stop(signal: string, exit: boolean) {
    if (stopping) return;
    console.info(`[worker] ${signal} received, draining ${running} job(s)…`);
    stopping = true;
    const deadline = Date.now() + 30_000;
    while (running > 0 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 250));
    if (exit) {
      await prisma.$disconnect();
      process.exit(0);
    }
  }

  if (embedded) {
    // Inside Next.js: let Next handle the process exit, we only stop taking new jobs.
    process.once("SIGTERM", () => void stop("SIGTERM", false));
    process.once("SIGINT", () => void stop("SIGINT", false));
  } else {
    process.on("SIGINT", () => void stop("SIGINT", true));
    process.on("SIGTERM", () => void stop("SIGTERM", true));
  }

  console.info(
    `[worker] ${workerId} started${embedded ? " inside the web app" : ""} (concurrency ${e.WORKER_CONCURRENCY}, AI concurrency ${e.OPENAI_CONCURRENCY})`,
  );
  void pollLoop();
  void timerLoop();
  void housekeepingLoop();
}
