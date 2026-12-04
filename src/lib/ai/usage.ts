// AI usage ledger + spend controls. Every OpenAI call is reserved here first (inside one
// Postgres advisory lock, so parallel requests can never overshoot a budget), then finished
// with the real token counts and cost reported by OpenAI.
import type { Prisma } from "@prisma/client";
import { prisma } from "../db";
import { getSettings } from "../settings";
import { costUsd } from "./pricing";
import { periodStartsIST } from "./fingerprint";

export { fingerprint, periodStartsIST } from "./fingerprint";

export type AiOperation = "QUESTION_GENERATION" | "ANSWER_EVALUATION";

/** Global lock id for budget checks (any constant bigint works; must be the same everywhere). */
const BUDGET_LOCK_ID = 7_311_001;
/** A reservation older than this is treated as a crashed call and no longer counts. */
const STALE_RESERVATION_MS = 15 * 60_000;
/** Same generation request (same fingerprint) cannot run twice within this window. */
const DUPLICATE_WINDOW_MS = 5 * 60_000;

export class AiLimitError extends Error {
  constructor(
    message: string,
    public readonly code: "BUDGET" | "DUPLICATE",
  ) {
    super(message);
    this.name = "AiLimitError";
  }
}

type Tx = Prisma.TransactionClient;

/** Spend since `since`: finished calls at their real cost + live reservations at their estimate. */
async function spentSince(tx: Tx, since: Date): Promise<number> {
  const [done, reserved] = await Promise.all([
    tx.aiUsage.aggregate({ _sum: { costUsd: true }, where: { createdAt: { gte: since }, status: { in: ["OK", "ERROR"] } } }),
    tx.aiUsage.aggregate({
      _sum: { estimatedCostUsd: true },
      where: { createdAt: { gte: new Date(Math.max(since.getTime(), Date.now() - STALE_RESERVATION_MS)) }, status: "RESERVED" },
    }),
  ]);
  return (done._sum.costUsd ?? 0) + (reserved._sum.estimatedCostUsd ?? 0);
}

type ReserveOutcome =
  | { kind: "ok"; id: string }
  | { kind: "duplicate" }
  | { kind: "budget"; label: string; limit: number; spent: number };

export interface Reservation {
  id: string;
  startedAt: number;
}

/**
 * Reserve budget for one AI call. Throws AiLimitError (and records a BLOCKED_* row) when the
 * daily/monthly budget would be exceeded or the same generation request is already running.
 */
export async function reserveAiCall(args: {
  operation: AiOperation;
  model: string;
  estimatedCostUsd: number;
  userId?: string | null;
  fingerprint?: string | null;
}): Promise<Reservation> {
  const s = await getSettings();
  const { day, month } = periodStartsIST();
  const base = { operation: args.operation, model: args.model, userId: args.userId ?? null, fingerprint: args.fingerprint ?? null, estimatedCostUsd: args.estimatedCostUsd };

  const outcome = await prisma.$transaction(async (tx): Promise<ReserveOutcome> => {
    // Serialises budget checks across all app processes. Released automatically at commit.
    await tx.$queryRawUnsafe(`SELECT 1 AS ok FROM (SELECT pg_advisory_xact_lock(${BUDGET_LOCK_ID}::bigint)) AS l`);

    if (args.fingerprint) {
      const running = await tx.aiUsage.findFirst({
        where: { fingerprint: args.fingerprint, status: "RESERVED", createdAt: { gte: new Date(Date.now() - DUPLICATE_WINDOW_MS) } },
        select: { id: true },
      });
      if (running) {
        await tx.aiUsage.create({ data: { ...base, status: "BLOCKED_DUPLICATE", note: `same request already running (${running.id})` } });
        return { kind: "duplicate" };
      }
    }

    const checks: [number, Date, string][] = [
      [s.aiDailyBudgetUsd, day, "Daily"],
      [s.aiMonthlyBudgetUsd, month, "Monthly"],
    ];
    for (const [limit, since, label] of checks) {
      if (!(limit > 0)) continue;
      const spent = await spentSince(tx, since);
      if (spent + args.estimatedCostUsd > limit) {
        await tx.aiUsage.create({ data: { ...base, status: "BLOCKED_BUDGET", note: `${label} budget $${limit} — spent $${spent.toFixed(4)}` } });
        return { kind: "budget", label, limit, spent };
      }
    }

    const row = await tx.aiUsage.create({ data: { ...base, status: "RESERVED" }, select: { id: true } });
    return { kind: "ok", id: row.id };
  }, { maxWait: 15_000, timeout: 15_000 });

  if (outcome.kind === "duplicate")
    throw new AiLimitError("The same AI generation is already running. Wait for it to finish instead of clicking again.", "DUPLICATE");
  if (outcome.kind === "budget")
    throw new AiLimitError(
      `${outcome.label} AI budget reached ($${outcome.spent.toFixed(2)} of $${outcome.limit}). Raise it in Settings → AI, or wait for the next ${outcome.label === "Daily" ? "day" : "month"}.`,
      "BUDGET",
    );
  return { id: outcome.id, startedAt: Date.now() };
}

/** Record the real outcome of a reserved call. Never throws (bookkeeping must not break the feature). */
export async function finishAiCall(
  r: Reservation,
  result: {
    ok: boolean;
    model: string;
    inputTokens?: number;
    cachedInputTokens?: number;
    outputTokens?: number;
    gatewayCache?: string | null;
    note?: string | null;
  },
) {
  const input = result.inputTokens ?? 0;
  const cached = result.cachedInputTokens ?? 0;
  const output = result.outputTokens ?? 0;
  try {
    await prisma.aiUsage.update({
      where: { id: r.id },
      data: {
        status: result.ok ? "OK" : "ERROR",
        model: result.model,
        inputTokens: input,
        cachedInputTokens: cached,
        outputTokens: output,
        // A gateway cache HIT is served by Cloudflare and not billed by OpenAI.
        costUsd: result.gatewayCache === "HIT" ? 0 : costUsd(result.model, input, cached, output),
        durationMs: Date.now() - r.startedAt,
        gatewayCache: result.gatewayCache ?? null,
        note: result.note?.slice(0, 300) ?? null,
      },
    });
  } catch (err) {
    console.error("[ai.usage] could not record call", err);
  }
}

/** Record work that was done WITHOUT an AI call (e.g. blank answer, bank reuse) so savings are visible. */
export async function recordSkippedAiCall(args: { operation: AiOperation; model: string; note: string; userId?: string | null }) {
  try {
    await prisma.aiUsage.create({
      data: { operation: args.operation, model: args.model, status: "SKIPPED", userId: args.userId ?? null, note: args.note.slice(0, 300) },
    });
  } catch (err) {
    console.error("[ai.usage] could not record skipped call", err);
  }
}
