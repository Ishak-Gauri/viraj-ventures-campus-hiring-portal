import { candidateOrResponse, handleApiError, jsonOk, readJson } from "@/lib/api";
import { recordViolation, saveResponses, submitAttempt, type SaveItem } from "@/lib/attempt-service";
import { getSettings } from "@/lib/settings";
import { audit } from "@/lib/audit";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Called when the candidate switches tab / minimises / leaves the test window.
 * The server decides (per Admin → Settings) whether to warn or submit the test.
 */
export async function POST(req: Request) {
  const c = await candidateOrResponse();
  if (c instanceof Response) return c;
  try {
    const body = await readJson<{ items?: SaveItem[] }>(req, 512 * 1024).catch(() => ({}) as { items?: SaveItem[] });
    const settings = await getSettings();
    if (settings.tabSwitchPolicy === "OFF") return jsonOk({ action: "IGNORE" });

    // Save any unsent answers first so nothing is lost.
    if (Array.isArray(body.items) && body.items.length) {
      await saveResponses(c.aid, c.nonce, body.items.slice(0, 50)).catch(() => undefined);
    }

    const count = await recordViolation(c.aid, c.nonce);
    if (count === 0) {
      const a = await prisma.attempt.findUnique({ where: { id: c.aid }, select: { state: true, sessionNonce: true } });
      if (a?.state === "IN_PROGRESS" && a.sessionNonce !== c.nonce) return jsonOk({ action: "SESSION_ELSEWHERE" });
      if (a?.state === "IN_PROGRESS") return jsonOk({ action: "IGNORE" });
      return jsonOk({ action: "SUBMITTED" }); // already submitted / not active
    }
    await audit({ type: "CANDIDATE", id: c.sub }, "proctor.tab_switch", { type: "Attempt", id: c.aid }, { count });

    const allowed = settings.tabSwitchPolicy === "WARN" ? settings.tabSwitchWarnings : 0;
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