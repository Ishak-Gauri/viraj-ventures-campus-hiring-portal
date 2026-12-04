import { redirect } from "next/navigation";
import { getCandidateSession } from "@/lib/candidate-session";
import { candidateRoute, sameRoute } from "@/lib/candidate-route";
import { TakeView } from "../../../take/take-view";

export const dynamic = "force-dynamic";
export const metadata = { title: "Assessment" };

type Params = Promise<{ role: string; candidateId: string }>;

/** /assessment/{role}/{candidateId}/take — the test; other candidates' addresses redirect to your own. */
export default async function CandidateTakePage({ params }: { params: Params }) {
  const session = await getCandidateSession();
  if (!session) redirect("/");
  const route = await candidateRoute(session);
  if (!route) redirect("/");
  if (!sameRoute(route, await params)) redirect(route.paths.take);
  return <TakeView paths={route.paths} />;
}
