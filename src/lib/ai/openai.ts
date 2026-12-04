import OpenAI from "openai";
import { env } from "../env";
import { costUsd, estimateTokens } from "./pricing";
import { finishAiCall, reserveAiCall, type AiOperation } from "./usage";

let client: OpenAI | null = null;

/** True when calls go through Cloudflare AI Gateway (AI_GATEWAY_URL set in .env). */
export function viaGateway(): boolean {
  return Boolean(env().AI_GATEWAY_URL);
}

export function openai(): OpenAI {
  const e = env();
  if (!e.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not configured");
  if (!client) {
    client = new OpenAI({
      apiKey: e.OPENAI_API_KEY, // stays server-side; the gateway forwards it to OpenAI
      timeout: e.OPENAI_TIMEOUT_MS,
      maxRetries: e.OPENAI_MAX_RETRIES, // SDK retries 429/5xx with exponential backoff
      ...(e.AI_GATEWAY_URL ? { baseURL: e.AI_GATEWAY_URL.replace(/\/+$/, "") } : {}),
      ...(e.AI_GATEWAY_URL && e.CF_AIG_TOKEN ? { defaultHeaders: { "cf-aig-authorization": `Bearer ${e.CF_AIG_TOKEN}` } } : {}),
    });
  }
  return client;
}

export function aiConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY);
}

/** Reasoning-style models reject `temperature`; everything else gets 0 for consistency. */
export function samplingFor(model: string, temperature = 0): { temperature?: number } {
  return /^(o\d|gpt-5)/i.test(model) ? {} : { temperature };
}

export interface AiCallMeta {
  operation: AiOperation;
  userId?: string | null;
  /** Duplicate-request guard: the same fingerprint cannot run twice at once. */
  fingerprint?: string | null;
  /** Expected output size, used only to reserve budget before the call. */
  expectedOutputTokens: number;
  /** Candidate answers: never store the payload in gateway logs. */
  privatePayload?: boolean;
}

export interface CompletionUsage {
  inputTokens: number;
  cachedInputTokens: number;
  outputTokens: number;
}

/**
 * Call the Chat Completions API with a strict JSON schema and parse the result.
 * Every call is budget-checked and recorded in the AiUsage table (tokens, cached tokens, cost).
 */
export async function structuredCompletion<T>(args: {
  model: string;
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
  temperature?: number;
  maxTokens?: number;
  meta: AiCallMeta;
}): Promise<{ data: T; usage: CompletionUsage }> {
  const schemaText = JSON.stringify(args.schema);
  const estInput = estimateTokens(args.system) + estimateTokens(args.user) + estimateTokens(schemaText);
  const estOutput = Math.min(args.maxTokens ?? args.meta.expectedOutputTokens, args.meta.expectedOutputTokens);
  const reservation = await reserveAiCall({
    operation: args.meta.operation,
    model: args.model,
    estimatedCostUsd: costUsd(args.model, estInput, 0, estOutput),
    userId: args.meta.userId,
    fingerprint: args.meta.fingerprint,
  });

  // Gateway: never serve a cached response (generation must vary; evaluations are per candidate)
  // and never keep candidate answers in Cloudflare logs.
  const headers: Record<string, string> = {};
  if (viaGateway()) {
    headers["cf-aig-skip-cache"] = "true";
    if (args.meta.privatePayload) headers["cf-aig-collect-log-payload"] = "false";
  }

  let usage: CompletionUsage = { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 };
  let gatewayCache: string | null = null;
  try {
    const { data: res, response } = await openai()
      .chat.completions.create(
        {
          model: args.model,
          ...samplingFor(args.model, args.temperature ?? 0),
          ...(args.maxTokens ? { max_completion_tokens: args.maxTokens } : {}),
          // Fixed system prompt first, then the user prompt (stable parts first) — lets OpenAI prompt caching reuse the prefix.
          messages: [
            { role: "system", content: args.system },
            { role: "user", content: args.user },
          ],
          response_format: {
            type: "json_schema",
            json_schema: { name: args.schemaName, strict: true, schema: args.schema },
          },
        },
        { headers },
      )
      .withResponse();
    gatewayCache = response.headers.get("cf-aig-cache-status");
    usage = {
      inputTokens: res.usage?.prompt_tokens ?? 0,
      cachedInputTokens: res.usage?.prompt_tokens_details?.cached_tokens ?? 0,
      outputTokens: res.usage?.completion_tokens ?? 0,
    };

    const choice = res.choices[0];
    const msg = choice?.message;
    const fail = (m: string): never => {
      throw new Error(m);
    };
    if (choice?.finish_reason === "length")
      fail("AI output was cut off by the token limit. Increase “Max output tokens” in Settings → AI, or generate fewer questions at a time.");
    if (!msg) fail("Empty response from AI provider");
    if (msg!.refusal) fail(`AI refused: ${msg!.refusal}`);
    if (!msg!.content) fail("AI response had no content");
    const data = JSON.parse(msg!.content!) as T;
    await finishAiCall(reservation, { ok: true, model: res.model || args.model, ...usage, gatewayCache });
    return { data, usage };
  } catch (err) {
    // Tokens already used (e.g. cut-off output) are still billed, so record them too.
    await finishAiCall(reservation, { ok: false, model: args.model, ...usage, gatewayCache, note: err instanceof Error ? err.message : String(err) });
    throw err;
  }
}

/** Tiny semaphore to cap concurrent AI calls per process. */
export function createLimiter(max: number) {
  let active = 0;
  const queue: Array<() => void> = [];
  const next = () => {
    if (active >= max) return;
    const run = queue.shift();
    if (run) {
      active++;
      run();
    }
  };
  return async function limit<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      queue.push(() => {
        fn()
          .then(resolve, reject)
          .finally(() => {
            active--;
            next();
          });
      });
      next();
    });
  };
}

/** True for errors that retrying cannot fix (wrong/revoked key, no credit, no access to the model). */
export function isPermanentAiError(err: unknown): boolean {
  const status = (err as { status?: number } | null)?.status;
  const code = (err as { code?: string } | null)?.code;
  return status === 401 || status === 403 || code === "insufficient_quota" || code === "model_not_found";
}

/** Plain-language message for an OpenAI error (never includes the key itself). */
export function friendlyAiError(err: unknown): string {
  const status = (err as { status?: number } | null)?.status;
  const code = (err as { code?: string } | null)?.code;
  if (status === 401) return "OpenAI API key is wrong or has been revoked. Put a valid key in OPENAI_API_KEY in the server .env file and restart the app.";
  if (code === "insufficient_quota") return "The OpenAI account has no credit left. Add billing/credit on platform.openai.com.";
  if (status === 403 || code === "model_not_found") return "This OpenAI key cannot use the selected model. Pick another model in Settings → AI.";
  if (status === 429) return "OpenAI rate limit reached — it will be retried automatically.";
  const msg = err instanceof Error ? err.message : String(err);
  return msg.replace(/sk-[A-Za-z0-9_*-]{6,}/g, "sk-…").slice(0, 300);
}
