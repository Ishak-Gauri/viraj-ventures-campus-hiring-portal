import { staffOrResponse } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";
import { aiGenerateSchema, zodMessage } from "@/lib/validators";
import { aiConfigured, friendlyAiError, isOutOfCredit } from "@/lib/ai/openai";
import { generateBatch, readPlan } from "@/lib/ai/generate-batch";
import { audit } from "@/lib/audit";
import { AiLimitError } from "@/lib/ai/usage";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

/** Topic-based generation. Optional: sectionId (add to pool), autoApprove, difficulty=MIX with easy/medium/hard. */
export async function POST(req: Request) {
  const user = await staffOrResponse("questions.generate");
  if (user instanceof Response) return user;
  if (!aiConfigured()) return jsonError(503, "AI is not configured. Set OPENAI_API_KEY on the server.", "AI_DISABLED");
  const settings = await getSettings();
  if (!settings.aiGenerationEnabled) return jsonError(503, "AI question generation is switched off in Settings → AI.", "AI_DISABLED");

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const plan = readPlan(body, settings);
  if ("error" in plan) return jsonError(400, plan.error, "VALIDATION");
  const parsed = aiGenerateSchema.safeParse({ ...body, difficulty: plan[0].difficulty, count: plan[0].count });
  if (!parsed.success) return jsonError(400, zodMessage(parsed.error), "VALIDATION");
  const { difficulty: _d, count: _c, ...base } = parsed.data;

  try {
    const result = await generateBatch(base, plan, user.id, {
      sectionId: typeof body.sectionId === "string" && body.sectionId ? body.sectionId : undefined,
      autoApprove: body.autoApprove === true || body.autoApprove === "on" || body.autoApprove === "true",
    });
    await audit({ type: "STAFF", id: user.id }, "ai.questions_generated", null, {
      plan,
      sectionId: body.sectionId ?? null,
      created: result.created.length,
      attached: result.attached,
      reused: result.reused,
      approved: result.approved,
      model: result.model,
    });
    return jsonOk(result);
  } catch (err) {
    console.error("[ai.generate]", err);
    if (err instanceof AiLimitError) return jsonError(err.code === "BUDGET" ? 429 : 409, err.message, err.code === "BUDGET" ? "AI_BUDGET" : "AI_DUPLICATE");
    if (isOutOfCredit(err)) return jsonError(402, friendlyAiError(err), "AI_NO_CREDIT"); // credits finished: say so plainly
    const msg = friendlyAiError(err);
    return jsonError(502, `AI generation failed: ${msg.slice(0, 300)}`, "AI_ERROR");
  }
}
