import { candidateOrResponse, handleApiError, jsonOk } from "@/lib/api";
import { touchAttempt } from "@/lib/attempt-service";

export const dynamic = "force-dynamic";

/** Heartbeat while the test page is open and visible (every ~20 s). Used to notice a closed test. */
export async function POST() {
  const c = await candidateOrResponse();
  if (c instanceof Response) return c;
  try {
    return jsonOk({ ok: await touchAttempt(c.aid, c.nonce) });
  } catch (err) {
    return handleApiError(err);
  }
}
