import { redirect } from "next/navigation";
import { getCandidateSession } from "@/lib/candidate-session";
import { candidateRoute } from "@/lib/candidate-route";
import { SubmittedView } from "./submitted-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Submitted" };

/** Old address → /assessment/{role}/{candidateId}/submitted (keeps ?reason). Without a session: generic page. */
export default async function SubmittedRedirect({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  const session = await getCandidateSession();
  const route = session ? await candidateRoute(session) : null;
  if (route) redirect(reason ? `${route.paths.submitted}?reason=${encodeURIComponent(reason)}` : route.paths.submitted);
  return <SubmittedView reason={reason} />;
}
