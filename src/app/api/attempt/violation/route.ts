import { candidateOrResponse, handleApiError, jsonOk, readJson } from "@/lib/api";
import { saveResponses, type SaveItem } from "@/lib/attempt-service";
import { applyLeave, proctorRuleForAttempt } from "@/lib/proctor-rule";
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
    const body = await readJson<{ items?: SaveItem[]; vid?: string; at?: number }>(req, 512 * 1024).catch(() => ({}) as { items?: SaveItem[]; vid?: string; at?: number });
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

    // When the leave happened on the device (it may arrive late, after the candidate was offline).
    const at = typeof body.at === "number" && body.at > Date.now() - 86_400_000 && body.at < Date.now() + 300_000 ? new Date(body.at) : null;
    // "reopen-…": the test page was opened again in a new tab / window (closed and opened from a
    // copied link). It counts like closing the test — once: if the server already counted this
    // absence when the page loaded (closed for 45 s+), it is not counted twice.
    if (vid?.startsWith("reopen-")) {
      // Only the server's own "page was closed" count from this page load is the same absence.
      // A tab switch / warning just before (e.g. the warning box still open) is a different leave and
      // must not hide this one.
      const recent = await prisma.auditLog.findFirst({
        where: {
          action: "proctor.tab_switch",
          targetId: c.aid,
          createdAt: { gte: new Date(Date.now() - 90_000) },
          metadata: { path: ["vid"], string_starts_with: "closed-" },
        },
        select: { id: true },
      });
      if (recent) {
        const a = await prisma.attempt.findUnique({ where: { id: c.aid }, select: { state: true } });
        return jsonOk({ action: a?.state === "IN_PROGRESS" ? "IGNORE" : "SUBMITTED", repeat: true });
      }
      return jsonOk(await applyLeave(c, rule, vid, "closed", at));
    }
    return jsonOk(await applyLeave(c, rule, vid, vid?.startsWith("back-") ? "back" : "switch", at));
  } catch (err) {
    return handleApiError(err);
  }
}