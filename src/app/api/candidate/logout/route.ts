import { clearCandidateSession } from "@/lib/candidate-session";
import { jsonOk } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Ends the candidate's browser session (called after submission). */
export async function POST() {
  await clearCandidateSession();
  return jsonOk({ ok: true });
}