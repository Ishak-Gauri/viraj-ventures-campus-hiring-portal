import "server-only";
import { prisma } from "./db";
import { getSettings } from "./settings";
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
