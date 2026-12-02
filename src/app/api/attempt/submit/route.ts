import { prisma } from "@/lib/db";
import { candidateOrResponse, handleApiError, jsonError, jsonOk, readJson } from "@/lib/api";
import { submitAttempt } from "@/lib/attempt-service";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const c = await candidateOrResponse();
  if (c instanceof Response) return c;
  try {
    const body = await readJson<{ reason?: string }>(req, 1024);
    const reason = body?.reason === "TIMER_CLIENT" ? "TIMER_CLIENT" : "CANDIDATE";
    const done = await submitAttempt(c.aid, c.nonce, reason);
    if (!done) {
      const a = await prisma.attempt.findUnique({ where: { id: c.aid }, select: { state: true, sessionNonce: true } });
      if (!a) return jsonError(404, "Session not found", "NOT_FOUND");
      if (a.sessionNonce !== c.nonce) return jsonError(409, "This session was opened on another device.", "SESSION_REPLACED");
      if (a.state === "REGISTERED") return jsonError(409, "The assessment has not been started.", "NOT_STARTED");
      // Already submitted (double click / timer race) → treat as success.
    } else {
      await audit({ type: "CANDIDATE", id: c.sub }, "attempt.submitted", { type: "Attempt", id: c.aid }, { reason });
    }
    return jsonOk({ ok: true, redirect: "/assessment/submitted" });
  } catch (err) {
    return handleApiError(err);
  }
}
