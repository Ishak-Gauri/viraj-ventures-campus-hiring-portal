import { staffOrResponse } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";
import { aiGenerateSchema, zodMessage } from "@/lib/validators";
import { generateBatch, readPlan } from "@/lib/ai/generate-batch";
import { aiConfigured, friendlyAiError, isOutOfCredit } from "@/lib/ai/openai";
import { ExtractError, extractText } from "@/lib/ai/extract-text";
import { audit } from "@/lib/audit";
import { AiLimitError } from "@/lib/ai/usage";
import { getSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 180;

/** Upload a PDF / Word / text file → AI generates draft questions grounded in that document. */
export async function POST(req: Request) {
  const user = await staffOrResponse("questions.generate");
  if (user instanceof Response) return user;
  if (!aiConfigured()) return jsonError(503, "AI is not configured. Set OPENAI_API_KEY on the server.", "AI_DISABLED");
  const settings = await getSettings();
  if (!settings.aiGenerationEnabled) return jsonError(503, "AI question generation is switched off in Settings → AI.", "AI_DISABLED");

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return jsonError(400, "Upload failed. Please choose the file again.", "VALIDATION");
  }
  const file = form.get("file");
  if (!(file instanceof File)) return jsonError(400, "Choose a PDF, Word (.docx) or text file.", "VALIDATION");
  if (file.size > settings.aiMaxUploadMB * 1024 * 1024)
    return jsonError(400, `File is larger than ${settings.aiMaxUploadMB} MB (limit set in Settings → AI).`, "BAD_FILE");
  const MAX_SOURCE_CHARS = settings.aiMaxSourceChars;

  const baseName = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 120) || "Document";
  const fields = Object.fromEntries([...form.entries()].filter(([k, v]) => k !== "file" && typeof v === "string"));
  const plan = readPlan(fields, settings);
  if ("error" in plan) return jsonError(400, plan.error, "VALIDATION");
  const parsed = aiGenerateSchema.safeParse({
    ...fields,
    difficulty: plan[0].difficulty,
    count: plan[0].count,
    topic: (fields.topic as string)?.trim() || baseName,
    subject: (fields.subject as string)?.trim() || "General",
  });
  if (!parsed.success) return jsonError(400, zodMessage(parsed.error), "VALIDATION");
  const { difficulty: _d, count: _c, ...base } = parsed.data;

  let text: string;
  let pages: number | undefined;
  try {
    ({ text, pages } = await extractText(file));
  } catch (err) {
    if (err instanceof ExtractError) return jsonError(400, err.message, "BAD_FILE");
    console.error("[ai.file] extract failed", err);
    return jsonError(400, "Could not read this file. If it is a scanned PDF, upload a text-based PDF or Word file.", "BAD_FILE");
  }
  if (text.length < 200)
    return jsonError(400, "Very little readable text was found. Scanned/image-only PDFs are not supported — use a text PDF or Word file.", "NO_TEXT");

  const truncated = text.length > MAX_SOURCE_CHARS;
  try {
    const result = await generateBatch(
      { ...base, sourceText: text.slice(0, MAX_SOURCE_CHARS), sourceName: file.name },
      plan,
      user.id,
      {
        sectionId: typeof fields.sectionId === "string" && fields.sectionId ? fields.sectionId : undefined,
        autoApprove: fields.autoApprove === "on" || fields.autoApprove === "true",
      },
    );
    await audit({ type: "STAFF", id: user.id }, "ai.questions_generated_from_file", null, {
      file: file.name,
      bytes: file.size,
      pages,
      chars: text.length,
      truncated,
      created: result.created.length,
      attached: result.attached,
      reused: result.reused,
      context: result.context,
      approved: result.approved,
      model: result.model,
    });
    return jsonOk({ ...result, file: { name: file.name, pages, chars: text.length, truncated } });
  } catch (err) {
    console.error("[ai.file] generation failed", err);
    if (err instanceof AiLimitError) return jsonError(err.code === "BUDGET" ? 429 : 409, err.message, err.code === "BUDGET" ? "AI_BUDGET" : "AI_DUPLICATE");
    if (isOutOfCredit(err)) return jsonError(402, friendlyAiError(err), "AI_NO_CREDIT"); // credits finished: say so plainly
    const msg = friendlyAiError(err);
    return jsonError(502, `AI generation failed: ${msg.slice(0, 300)}`, "AI_ERROR");
  }
}
