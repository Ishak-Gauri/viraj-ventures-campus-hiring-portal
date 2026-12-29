import { prisma } from "./db";
import { getSettings } from "./settings";
import { audit } from "./audit";
import { recordViolation, submitAttempt, touchAttempt } from "./attempt-service";
import { proctorRule, type ProctorRule } from "./proctoring";

/** The tab-switch rule that applies to this attempt: its drive's own rule, else Settings. */
export async function proctorRuleForAttempt(attemptId: string): Promise<ProctorRule> {
  const [settings, attempt] = await Promise.all([
    getSettings(),
    prisma.attempt.findUnique({
      where: { id: attemptId },
      select: { candidate: { select: { drive: { select: { tabSwitchPolicy: true, tabSwitchWarnings: true } } } } },
    }),
  ]);
  return proctorRule(settings, attempt?.candidate.drive);
}

export interface LeaveResult {
  action: "IGNORE" | "WARN" | "SUBMITTED" | "SESSION_ELSEWHERE";
  count?: number;
  remaining?: number;
  repeat?: boolean;
}

type Who = { aid: string; nonce: string; sub: string };

/**
 * One "leave" of the test window (tab switch, app switch, or the test page closed and opened
 * again). Counts it once per `vid` and warns or submits according to the drive's rule.
 */
export async function applyLeave(c: Who, rule: ProctorRule, vid: string | null, kind: "switch" | "closed" | "back" = "switch", at: Date | null = null): Promise<LeaveResult> {
  if (rule.policy === "OFF") return { action: "IGNORE" };
  const allowed = rule.policy === "WARN" ? rule.warnings : 0;

  if (vid) {
    const seen = await prisma.auditLog.findFirst({
      where: { action: "proctor.tab_switch", targetId: c.aid, metadata: { path: ["vid"], equals: vid } },
      select: { id: true },
    });
    if (seen) {
      const a = await prisma.attempt.findUnique({ where: { id: c.aid }, select: { state: true, tabSwitchCount: true } });
      if (a?.state !== "IN_PROGRESS") return { action: "SUBMITTED", repeat: true };
      return { action: "WARN", count: a.tabSwitchCount, remaining: Math.max(0, allowed - a.tabSwitchCount), repeat: true };
    }
  }

  const count = await recordViolation(c.aid, c.nonce);
  if (count === 0) {
    const a = await prisma.attempt.findUnique({ where: { id: c.aid }, select: { state: true, sessionNonce: true } });
    if (a?.state === "IN_PROGRESS" && a.sessionNonce !== c.nonce) return { action: "SESSION_ELSEWHERE" };
    if (a?.state === "IN_PROGRESS") return { action: "IGNORE" };
    return { action: "SUBMITTED" }; // already submitted / not active
  }
  await audit({ type: "CANDIDATE", id: c.sub }, "proctor.tab_switch", { type: "Attempt", id: c.aid }, { count, kind, ...(vid ? { vid } : {}), ...(at ? { leftAt: at.toISOString() } : {}) });

  if (count > allowed) {
    await submitAttempt(c.aid, c.nonce, "TAB_SWITCH");
    await audit({ type: "CANDIDATE", id: c.sub }, "attempt.submitted", { type: "Attempt", id: c.aid }, { reason: "TAB_SWITCH", count, kind });
    return { action: "SUBMITTED", count };
  }
  return { action: "WARN", count, remaining: allowed - count };
}

/** No heartbeat for this long = the test page was closed (a refresh takes a few seconds). */
export const CLOSED_AFTER_MS = 45_000;

/**
 * Called when the test page is opened. If the page had been closed (browser/tab closed, phone
 * killed the tab) for longer than CLOSED_AFTER_MS, that counts as leaving the test — unless a
 * tab-switch for this absence was already recorded.
 */
export async function checkReturnAfterClose(c: Who): Promise<LeaveResult | null> {
  const a = await prisma.attempt.findUnique({ where: { id: c.aid }, select: { state: true, sessionNonce: true, lastSeenAt: true } });
  if (!a || a.state !== "IN_PROGRESS" || a.sessionNonce !== c.nonce) return null;
  const last = a.lastSeenAt;
  await touchAttempt(c.aid, c.nonce);
  if (!last || Date.now() - last.getTime() < CLOSED_AFTER_MS) return null;

  const rule = await proctorRuleForAttempt(c.aid);
  if (rule.policy === "OFF") return null;
  const already = await prisma.auditLog.findFirst({
    where: { action: "proctor.tab_switch", targetId: c.aid, createdAt: { gte: new Date(last.getTime() - 5_000) } },
    select: { id: true },
  });
  if (already) return null;
  return applyLeave(c, rule, `closed-${last.getTime()}`, "closed");
}
