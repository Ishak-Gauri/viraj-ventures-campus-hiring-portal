import { staffOrResponse } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";
import { aiConfigured, effectiveModel, usableModels } from "@/lib/ai/openai";
import { evalModel, genModel, getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

/**
 * Settings → AI → "Show the models this key can use".
 * Lists the chat models the OpenAI key's project allows, and which model each job really uses
 * (the chosen one, or the substitute picked automatically when the chosen one is not allowed).
 */
export async function GET() {
  const user = await staffOrResponse("settings.manage");
  if (user instanceof Response) return user;
  if (!aiConfigured()) return jsonError(409, "No OpenAI key is set (OPENAI_API_KEY in the server .env).", "AI_OFF");
  const models = await usableModels(true);
  if (!models) return jsonError(502, "Could not read the model list from OpenAI. Check the key and try again.", "AI_ERROR");
  const s = await getSettings();
  const gen = genModel(s);
  const ev = evalModel(s);
  return jsonOk({
    models,
    generation: { chosen: gen, allowed: models.includes(gen), inUse: effectiveModel(gen) },
    evaluation: { chosen: ev, allowed: models.includes(ev), inUse: effectiveModel(ev) },
  });
}
