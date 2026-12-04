import { redirect } from "next/navigation";
import { getCandidateSession } from "@/lib/candidate-session";
import { candidateRoute } from "@/lib/candidate-route";

export const dynamic = "force-dynamic";

/** Old address → /assessment/{role}/{candidateId}/take. */
export default async function TakeRedirect() {
  const session = await getCandidateSession();
  if (!session) redirect("/");
  const route = await candidateRoute(session);
  if (!route) redirect("/");
  redirect(route.paths.take);
}
