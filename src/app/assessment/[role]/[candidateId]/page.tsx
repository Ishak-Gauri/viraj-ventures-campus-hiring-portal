import { redirect } from "next/navigation";
import { getCandidateSession } from "@/lib/candidate-session";
import { candidateRoute, sameRoute } from "@/lib/candidate-route";
import { InstructionsView } from "../../instructions-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Instructions" };

type Params = Promise<{ role: string; candidateId: string }>;

/** /assessment/{role}/{candidateId} — only the logged-in candidate's own address is served. */
export default async function CandidateInstructionsPage({ params }: { params: Params }) {
  const session = await getCandidateSession();
  if (!session) redirect("/");
  const route = await candidateRoute(session);
  if (!route) redirect("/");
  if (!sameRoute(route, await params)) redirect(route.paths.home);
  return <InstructionsView paths={route.paths} />;
}
