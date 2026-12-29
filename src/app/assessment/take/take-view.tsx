import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getCandidateSession } from "@/lib/candidate-session";
import { getAttemptView } from "@/lib/attempt-service";
import { ExamClient } from "./exam-client";
import { tabRuleText } from "@/lib/proctoring";
import { checkReturnAfterClose, proctorRuleForAttempt } from "@/lib/proctor-rule";
import type { CandidatePaths } from "@/lib/candidate-urls";


/** The test itself. Rendered at /assessment/{role}/{candidateId}/take. */
export async function TakeView({ paths }: { paths: CandidatePaths }) {
  const session = await getCandidateSession();
  if (!session) redirect("/");
  const view = await getAttemptView(session.aid);
  if (!view) redirect("/");
  if (view.nonce !== session.nonce) redirect(paths.home); // shows "session opened elsewhere"
  if (view.state === "REGISTERED") redirect(paths.home);
  if (view.state !== "IN_PROGRESS") redirect(paths.submitted);
  if (view.expiresAt && new Date(view.expiresAt).getTime() < Date.now() - 60_000) redirect(paths.submitted);

  // Test page opened again after it was closed (tab/browser closed, phone killed the tab)?
  // That counts as leaving the test window under the drive's rule.
  const leave = await checkReturnAfterClose(session);
  if (leave?.action === "SUBMITTED") redirect(`${paths.submitted}?reason=tab`);
  if (leave?.action === "SESSION_ELSEWHERE") redirect(paths.home);
  const returnWarning =
    leave?.action === "WARN"
      ? (leave.remaining ?? 0) > 0
        ? `You closed or left the test (warning ${leave.count}). ${leave.remaining} warning(s) left — after that, your test will be submitted automatically.`
        : `You closed or left the test (warning ${leave.count}). This was your last warning — leaving again will submit your test.`
      : null;

  const { nonce: _n, ...initial } = view;
  const [rule, counted] = await Promise.all([
    proctorRuleForAttempt(session.aid),
    prisma.attempt.findUnique({ where: { id: session.aid }, select: { tabSwitchCount: true } }),
  ]);
  return (
    <ExamClient
      initial={initial}
      paths={paths}
      initialWarning={returnWarning}
      proctor={{
        policy: rule.policy,
        rule: tabRuleText(rule),
        strictFocus: rule.strictFocus,
        warnings: rule.warnings,
        count: counted?.tabSwitchCount ?? 0,
      }}
    />
  );
}