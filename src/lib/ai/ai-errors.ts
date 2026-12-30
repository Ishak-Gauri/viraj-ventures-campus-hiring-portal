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
