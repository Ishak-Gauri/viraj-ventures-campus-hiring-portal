import OpenAI from "openai";
import { env } from "../env";

let client: OpenAI | null = null;

export function openai(): OpenAI {
  const e = env();
  if (!e.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not configured");
  if (!client) {
    client = new OpenAI({ apiKey: e.OPENAI_API_KEY, timeout: e.OPENAI_TIMEOUT_MS, maxRetries: 2 });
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

/** Call the Chat Completions API with a strict JSON schema and parse the result. */
export async function structuredCompletion<T>(args: {
  model: string;
  system: string;
  user: string;
  schemaName: string;
  schema: Record<string, unknown>;
  temperature?: number;
  maxTokens?: number;
}): Promise<{ data: T; usage?: { prompt_tokens: number; completion_tokens: number } | null }> {
  const res = await openai().chat.completions.create({
    model: args.model,
    ...samplingFor(args.model, args.temperature ?? 0),
    ...(args.maxTokens ? { max_completion_tokens: args.maxTokens } : {}),
    messages: [
      { role: "system", content: args.system },
      { role: "user", content: args.user },
    ],
    response_format: {
      type: "json_schema",
      json_schema: { name: args.schemaName, strict: true, schema: args.schema },
    },
  });
  const msg = res.choices[0]?.message;
  if (res.choices[0]?.finish_reason === "length")
    throw new Error("AI output was cut off by the token limit. Increase “Max output tokens” in Settings → AI, or generate fewer questions at a time.");
  if (!msg) throw new Error("Empty response from AI provider");
  if (msg.refusal) throw new Error(`AI refused: ${msg.refusal}`);
  if (!msg.content) throw new Error("AI response had no content");
  return { data: JSON.parse(msg.content) as T, usage: res.usage };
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
