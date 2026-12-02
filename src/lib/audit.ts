import { Prisma } from "@prisma/client";
import { prisma } from "./db";

type Actor = { type: "STAFF" | "CANDIDATE" | "SYSTEM"; id?: string | null };

/**
 * Append an audit event. Never throws — auditing must not break the user action.
 * Pass `tx` to make the audit entry part of the same transaction.
 */
export async function audit(
  actor: Actor,
  action: string,
  target?: { type: string; id: string } | null,
  metadata?: Record<string, unknown>,
  opts?: { ip?: string | null; tx?: Prisma.TransactionClient },
) {
  const client = opts?.tx ?? prisma;
  try {
    await client.auditLog.create({
      data: {
        actorType: actor.type,
        actorId: actor.id ?? null,
        action,
        targetType: target?.type ?? null,
        targetId: target?.id ?? null,
        metadata: (metadata ?? undefined) as Prisma.InputJsonValue | undefined,
        ip: opts?.ip ?? null,
      },
    });
  } catch (err) {
    console.error("[audit] failed", action, err);
  }
}
