import { candidateOrResponse, handleApiError, jsonError, jsonOk, readJson } from "@/lib/api";
import { saveResponses } from "@/lib/attempt-service";
import { saveBatchSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

/** Hot path: batched autosave. One conditional UPDATE per item, no extra reads on success. */
export async function POST(req: Request) {
  const c = await candidateOrResponse();
  if (c instanceof Response) return c;
  try {
    const parsed = saveBatchSchema.safeParse(await readJson(req, 512 * 1024));
    if (!parsed.success) return jsonError(400, "Invalid save request", "VALIDATION");
    const result = await saveResponses(c.aid, c.nonce, parsed.data.items);
    return jsonOk({ ok: true, ...result, serverNow: new Date().toISOString() });
  } catch (err) {
    return handleApiError(err);
  }
}
