import OpenAI from "openai";
import { env } from "../env";
import { costUsd, estimateTokens } from "./pricing";
import { finishAiCall, reserveAiCall, type AiOperation } from "./usage";
import { fallbackModels, isChatModel, isModelAccessError, unsupportedParam } from "./ai-errors";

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

// ─── Any model works: the key's model list, and a substitute when a model is not available ───

let modelCache: { at: number; ids: string[] } | null = null;
/** Chat models this API key can use (from OpenAI's model list), cached for 10 minutes. Null if unknown. */
export async function usableModels(fresh = false): Promise<string[] | null> {
  if (!fresh && modelCache && Date.now() - modelCache.at < 10 * 60_000) return modelCache.ids;
  try {
    const ids: string[] = [];
    for await (const m of openai().models.list()) if (isChatModel(m.id)) ids.push(m.id);
    ids.sort();
    modelCache = { at: Date.now(), ids };
    return ids;
  } catch {
    return modelCache?.ids ?? null;
  }
}

// "gpt-4.1-mini is not allowed for this key → gpt-4o-mini worked": remembered for 30 minutes.
const substitutes = new Map<string, { model: string; until: number }>();
function substituteFor(model: string): string | null {
  const s = substitutes.get(model);
  return s && s.until > Date.now() ? s.model : null;
}
/** The model a call to `model` will really use right now (shown in Settings). */
export function effectiveModel(model: string): string {
  return substituteFor(model) ?? model;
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
    // Any model: if the chosen model is not available to this key, try the best one it can use;
    // if a model rejects a parameter (temperature, max_completion_tokens, strict JSON schema), drop or
    // swap just that parameter. What worked is remembered, so the next call goes straight there.
    let model = substituteFor(args.model) ?? args.model;
    let useTemperature = true;
    let tokenParam: "max_completion_tokens" | "max_tokens" = "max_completion_tokens";
    let strictJson = true;
    let candidates: string[] | null = null;
    const tried = new Set<string>();
    const call = () =>
      openai()
        .chat.completions.create(
          {
            model,
            ...(useTemperature ? samplingFor(model, args.temperature ?? 0) : {}),
            ...(args.maxTokens
              ? tokenParam === "max_tokens"
                ? { max_tokens: args.maxTokens }
                : { max_completion_tokens: args.maxTokens }
              : {}),
            // Fixed system prompt first, then the user prompt (stable parts first) — lets OpenAI prompt caching reuse the prefix.
            messages: [
              {
                role: "system",
                content: strictJson ? args.system : `${args.system}\n\nReply with one JSON object only, matching this JSON schema exactly:\n${schemaText}`,
              },
              { role: "user", content: args.user },
            ],
            response_format: strictJson
              ? ({ type: "json_schema", json_schema: { name: args.schemaName, strict: true, schema: args.schema } } as const)
              : ({ type: "json_object" } as const),
          },
          { headers },
        )
        .withResponse();
    let out: Awaited<ReturnType<typeof call>> | null = null;
    for (let step = 0; step < 8 && !out; step++) {
      try {
        out = await call();
      } catch (err) {
        const bad = unsupportedParam(err);
        if (bad === "temperature" && useTemperature) { useTemperature = false; continue; }
        if (bad === "max_completion_tokens" && tokenParam === "max_completion_tokens") { tokenParam = "max_tokens"; continue; }
        if (bad === "response_format" && strictJson) { strictJson = false; continue; }
        if (isModelAccessError(err)) {
          tried.add(model);
          candidates ??= fallbackModels(args.model, await usableModels());
          const next = candidates.find((m) => !tried.has(m));
          if (next) {
            console.warn(`[ai] model "${model}" is not available for this OpenAI key — trying "${next}"`);
            model = next;
            useTemperature = true;
            tokenParam = "max_completion_tokens";
            strictJson = true;
            continue;
          }
        }
        throw err;
      }
    }
    if (!out) throw new Error("AI request failed after trying other models.");
    if (model !== args.model) substitutes.set(args.model, { model, until: Date.now() + 30 * 60_000 });
    const { data: res, response } = out;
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

// Error messages live in ai-errors.ts (pure, tested); re-exported here for existing imports.
export { friendlyAiError, isOutOfCredit, isPermanentAiError, OUT_OF_CREDIT_MESSAGE } from "./ai-errors";
