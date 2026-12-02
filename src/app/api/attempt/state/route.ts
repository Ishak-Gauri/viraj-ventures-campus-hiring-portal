import { candidateOrResponse, handleApiError, jsonError, jsonOk } from "@/lib/api";
import { getAttemptView } from "@/lib/attempt-service";

export const dynamic = "force-dynamic";

/** Full attempt state — used after reconnection to re-sync answers and the server clock. */
export async function GET() {
  const c = await candidateOrResponse();
  if (c instanceof Response) return c;
  try {
    const view = await getAttemptView(c.aid);
    if (!view) return jsonError(404, "Session not found", "NOT_FOUND");
    if (view.nonce !== c.nonce) return jsonError(409, "This session was opened on another device.", "SESSION_REPLACED");
    const { nonce: _nonce, ...safe } = view;
    return jsonOk(safe);
  } catch (err) {
    return handleApiError(err);
  }
}
