import { redirect } from "next/navigation";
import { getCandidateSession } from "@/lib/candidate-session";
import { candidateRoute, sameRoute } from "@/lib/candidate-route";
import { SubmittedView } from "../../../submitted/submitted-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Submitted" };

type Params = Promise<{ role: string; candidateId: string }>;
type Search = Promise<{ reason?: string }>;

/**
 * /assessment/{role}/{candidateId}/submitted. After submit the candidate is logged out, so a reload
 * shows the generic confirmation — details are only shown while the session is valid.
 */
export default async function CandidateSubmittedPage({ params, searchParams }: { params: Params; searchParams: Search }) {
  const { reason } = await searchParams;
  const session = await getCandidateSession();
  const route = session ? await candidateRoute(session) : null;
  if (route && !sameRoute(route, await params)) redirect(route.paths.submitted);
  return <SubmittedView reason={reason} />;
}
