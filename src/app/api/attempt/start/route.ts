import { candidateOrResponse, handleApiError, jsonError, jsonOk, readJson } from "@/lib/api";
import { startAttempt } from "@/lib/attempt-service";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const c = await candidateOrResponse();
  if (c instanceof Response) return c;
  try {
    const body = await readJson<{ acknowledged?: boolean }>(req, 1024);
    if (body?.acknowledged !== true) return jsonError(400, "Please confirm you have read the instructions.", "NOT_ACKNOWLEDGED");
    const attempt = await startAttempt(c.aid, c.nonce);
    await audit({ type: "CANDIDATE", id: c.sub }, "attempt.started", { type: "Attempt", id: c.aid });
    return jsonOk({ ok: true, expiresAt: attempt.expiresAt, redirect: "/assessment/take" });
  } catch (err) {
    return handleApiError(err);
  }
}
