import { redirect } from "next/navigation";
import { getCandidateSession } from "@/lib/candidate-session";
import { getAttemptView } from "@/lib/attempt-service";
import { ExamClient } from "./exam-client";
import { getSettings } from "@/lib/settings";
import { tabRuleText } from "@/lib/proctoring";

export const dynamic = "force-dynamic";
export const metadata = { title: "Assessment" };

export default async function TakePage() {
  const session = await getCandidateSession();
  if (!session) redirect("/");
  const view = await getAttemptView(session.aid);
  if (!view) redirect("/");
  if (view.nonce !== session.nonce) redirect("/assessment"); // shows "session opened elsewhere"
  if (view.state === "REGISTERED") redirect("/assessment");
  if (view.state !== "IN_PROGRESS") redirect("/assessment/submitted");
  if (view.expiresAt && new Date(view.expiresAt).getTime() < Date.now() - 60_000) redirect("/assessment/submitted");

  const { nonce: _n, ...initial } = view;
  const settings = await getSettings();
  return <ExamClient initial={initial} proctor={{ policy: settings.tabSwitchPolicy, rule: tabRuleText(settings), strictFocus: settings.tabSwitchStrictFocus }} />;
}