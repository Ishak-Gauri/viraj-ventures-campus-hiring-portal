import { candidateOrResponse, handleApiError, jsonOk, readJson } from "@/lib/api";
import { recordViolation, saveResponses, submitAttempt, type SaveItem } from "@/lib/attempt-service";
import { proctorRuleForAttempt } from "@/lib/proctor-rule";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Called when the candidate switches tab / minimises / leaves the test window.
 * The server decides (drive rule, else Admin → Settings) whether to warn or submit the test.
 */
export async function POST(req: Request) {
  const c = await candidateOrResponse();
  if (c instanceof Response) return c;
  try {
    const body = await readJson<{ items?: SaveItem[]; vid?: string }>(req, 512 * 1024).catch(() => ({}) as { items?: SaveItem[]; vid?: string });
    // One id per "leave". Mobile browsers may deliver the same leave twice (beacon + resend when the
    // candidate comes back) — a repeat id never counts again, it only reports the current state.
    const vid = typeof body.vid === "string" && /^[A-Za-z0-9-]{8,64}$/.test(body.vid) ? body.vid : null;
    // The drive's own rule (set when the drive was created), else Settings → Test security.
    const rule = await proctorRuleForAttempt(c.aid);
    if (rule.policy === "OFF") return jsonOk({ action: "IGNORE" });

    // Save any unsent answers first so nothing is lost.
    if (Array.isArray(body.items) && body.items.length) {
      await saveResponses(c.aid, c.nonce, body.items.slice(0, 50)).catch(() => undefined);
    }

    if (vid) {
      const seen = await prisma.auditLog.findFirst({
        where: { action: "proctor.tab_switch", targetId: c.aid, metadata: { path: ["vid"], equals: vid } },
        select: { id: true },
      });
      if (seen) {
        const a = await prisma.attempt.findUnique({ where: { id: c.aid }, select: { state: true, tabSwitchCount: true } });
        if (a?.state !== "IN_PROGRESS") return jsonOk({ action: "SUBMITTED", repeat: true });
        const allowedNow = rule.policy === "WARN" ? rule.warnings : 0;
        return jsonOk({ action: "WARN", count: a.tabSwitchCount, remaining: Math.max(0, allowedNow - a.tabSwitchCount), repeat: true });
      }
    }

    const count = await recordViolation(c.aid, c.nonce);
    if (count === 0) {
      const a = await prisma.attempt.findUnique({ where: { id: c.aid }, select: { state: true, sessionNonce: true } });
      if (a?.state === "IN_PROGRESS" && a.sessionNonce !== c.nonce) return jsonOk({ action: "SESSION_ELSEWHERE" });
      if (a?.state === "IN_PROGRESS") return jsonOk({ action: "IGNORE" });
      return jsonOk({ action: "SUBMITTED" }); // already submitted / not active
    }
    await audit({ type: "CANDIDATE", id: c.sub }, "proctor.tab_switch", { type: "Attempt", id: c.aid }, { count, ...(vid ? { vid } : {}) });

    const allowed = rule.policy === "WARN" ? rule.warnings : 0;
    if (count > allowed) {
      await submitAttempt(c.aid, c.nonce, "TAB_SWITCH");
      await audit({ type: "CANDIDATE", id: c.sub }, "attempt.submitted", { type: "Attempt", id: c.aid }, { reason: "TAB_SWITCH", count });
      return jsonOk({ action: "SUBMITTED", count });
    }
    return jsonOk({ action: "WARN", count, remaining: allowed - count });
  } catch (err) {
    return handleApiError(err);
  }
}