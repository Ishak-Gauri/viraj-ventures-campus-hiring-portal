// Turning OpenAI errors into plain messages. Pure (no SDK import), so it is easy to test.

type AnyErr = {
  status?: number;
  code?: string | null;
  type?: string | null;
  message?: string;
  error?: { code?: string | null; type?: string | null; message?: string } | null;
};

function parts(err: unknown) {
  const e = (err ?? {}) as AnyErr;
  const status = typeof e.status === "number" ? e.status : undefined;
  const code = String(e.code ?? e.error?.code ?? "").toLowerCase();
  const type = String(e.type ?? e.error?.type ?? "").toLowerCase();
  const message = String((err instanceof Error ? err.message : e.message) ?? e.error?.message ?? err ?? "");
  return { status, code, type, message, lower: message.toLowerCase() };
}

/** The OpenAI account has run out of credit / billing is not active. */
export function isOutOfCredit(err: unknown): boolean {
  const { code, type, lower } = parts(err);
  return (
    ["insufficient_quota", "billing_hard_limit_reached", "billing_not_active", "account_deactivated"].includes(code) ||
    type === "insufficient_quota" ||
    /exceeded your current quota|insufficient[_ ]quota|billing|out of credit|credit balance|no credits?|payment/.test(lower)
  );
}

/** True for errors that retrying cannot fix (wrong/revoked key, no credit, no access to the model). */
export function isPermanentAiError(err: unknown): boolean {
  const { status, code } = parts(err);
  return status === 401 || status === 403 || isOutOfCredit(err) || code === "model_not_found";
}

export const OUT_OF_CREDIT_MESSAGE =
  "AI credits are finished — the OpenAI account has no balance left, so questions cannot be generated right now. Add credit at platform.openai.com → Settings → Billing, then try again. You can still write questions by hand.";

/** Plain-language message for an OpenAI error (never includes the key itself). */
export function friendlyAiError(err: unknown): string {
  const { status, code, lower, message } = parts(err);
  if (isOutOfCredit(err)) return OUT_OF_CREDIT_MESSAGE;
  if (status === 401 || code === "invalid_api_key")
    return "OpenAI API key is wrong or has been revoked. Put a valid key in OPENAI_API_KEY in the server .env file and restart the app.";
  if (code === "model_not_found" || ((status === 403 || status === 404) && /model/.test(lower)))
    return "This OpenAI key cannot use the selected model. Pick another model in Settings → AI.";
  if (status === 403)
    return "OpenAI refused this request (403). Check that the API key's project is active and allowed to use this model on platform.openai.com.";
  if (status === 429) return "OpenAI is busy (rate limit). Wait a minute and try again.";
  if (status && status >= 500) return "OpenAI is having a problem right now. Try again in a few minutes.";
  return message.replace(/sk-[A-Za-z0-9_*-]{6,}/g, "sk-…").slice(0, 300) || "AI request failed.";
}

// ─── Any model: what to do when the chosen model or one of its parameters is not accepted ───

/** The key's project cannot use this model, or the model name does not exist. */
export function isModelAccessError(err: unknown): boolean {
  const { status, code, lower } = parts(err);
  if (isOutOfCredit(err)) return false;
  if (code === "model_not_found") return true;
  return (status === 403 || status === 404) && /(access to model|does not exist|model[^a-z]*not found|unknown model|invalid model)/.test(lower);
}

/** A parameter this model does not accept (newer / reasoning models differ), or null. */
export function unsupportedParam(err: unknown): "temperature" | "max_completion_tokens" | "response_format" | null {
  const { status, lower } = parts(err);
  if (status !== 400) return null;
  if (!/(unsupported|not supported|does not support|only the default|unrecognized)/.test(lower)) return null;
  if (lower.includes("temperature")) return "temperature";
  if (lower.includes("max_completion_tokens")) return "max_completion_tokens";
  if (lower.includes("response_format") || lower.includes("json_schema") || lower.includes("structured output")) return "response_format";
  return null;
}

/** Usable for chat (not audio, images, embeddings, realtime …). */
export function isChatModel(id: string): boolean {
  const m = id.toLowerCase();
  if (!/^(gpt-|o\d|chatgpt-)/.test(m)) return false;
  return !/(audio|realtime|tts|transcribe|whisper|image|dall-e|embedding|search|instruct|moderation|codex)/.test(m);
}

/** Good, cheap models first when the chosen one cannot be used. */
export const PREFERRED_MODELS = ["gpt-4.1-mini", "gpt-4o-mini", "gpt-5-mini", "gpt-4.1", "gpt-4o", "gpt-4.1-nano", "gpt-5-nano", "gpt-5", "o4-mini"];

/**
 * Models to try instead of `requested`, best first. When the key's model list is known, only those;
 * otherwise the usual names. Dated snapshots (gpt-4o-mini-2024-07-18) come after the plain names.
 */
export function fallbackModels(requested: string, available: string[] | null): string[] {
  const req = requested.toLowerCase();
  const pool = (available ?? PREFERRED_MODELS).filter(isChatModel).filter((m) => m.toLowerCase() !== req);
  const rank = (m: string) => {
    const i = PREFERRED_MODELS.indexOf(m.toLowerCase());
    return i >= 0 ? i : PREFERRED_MODELS.length + (/\d{4}-\d{2}-\d{2}$/.test(m) ? 100 : 0) + (/mini|nano/.test(m) ? 0 : 50);
  };
  return [...new Set(pool)].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}
