/**
 * OpenAI list prices in USD per 1M tokens (standard tier, from developers.openai.com/api/docs/pricing,
 * checked Dec 2026). Prices change — override or add models without a deploy via .env:
 *   AI_PRICING_JSON={"gpt-4.1-mini":{"input":0.4,"cachedInput":0.1,"output":1.6}}
 * Costs shown in the app are estimates from token counts; your OpenAI invoice is the final word.
 */
export interface ModelPrice {
  input: number;
  cachedInput: number;
  output: number;
}

const DEFAULT_PRICES: Record<string, ModelPrice> = {
  "gpt-4.1-mini": { input: 0.4, cachedInput: 0.1, output: 1.6 },
  "gpt-4.1-nano": { input: 0.1, cachedInput: 0.025, output: 0.4 },
  "gpt-4.1": { input: 2.0, cachedInput: 0.5, output: 8.0 },
  "gpt-4o-mini": { input: 0.15, cachedInput: 0.075, output: 0.6 },
  "gpt-4o": { input: 2.5, cachedInput: 1.25, output: 10.0 },
  "gpt-5-nano": { input: 0.05, cachedInput: 0.005, output: 0.4 },
  "gpt-5-mini": { input: 0.25, cachedInput: 0.025, output: 2.0 },
  "gpt-5": { input: 1.25, cachedInput: 0.125, output: 10.0 },
};

/** Used for models not in the table — deliberately high so budgets stay on the safe side. */
export const UNKNOWN_MODEL_PRICE: ModelPrice = { input: 2.5, cachedInput: 1.25, output: 15.0 };

let merged: Record<string, ModelPrice> | null = null;

function prices(): Record<string, ModelPrice> {
  if (merged) return merged;
  merged = { ...DEFAULT_PRICES };
  const raw = process.env.AI_PRICING_JSON;
  if (raw) {
    try {
      const extra = JSON.parse(raw) as Record<string, Partial<ModelPrice>>;
      for (const [name, p] of Object.entries(extra)) {
        if (typeof p?.input !== "number" || typeof p?.output !== "number") continue;
        merged[name.toLowerCase()] = { input: p.input, output: p.output, cachedInput: typeof p.cachedInput === "number" ? p.cachedInput : p.input };
      }
    } catch {
      console.error("[ai] AI_PRICING_JSON is not valid JSON — using built-in prices");
    }
  }
  return merged;
}

/** Price for a model id; dated ids like "gpt-4.1-mini-2025-04-14" match their base name (longest match wins). */
export function priceFor(model: string): { price: ModelPrice; known: boolean } {
  const table = prices();
  const id = model.trim().toLowerCase();
  if (table[id]) return { price: table[id], known: true };
  const base = Object.keys(table)
    .filter((k) => id.startsWith(`${k}-`))
    .sort((a, b) => b.length - a.length)[0];
  return base ? { price: table[base], known: true } : { price: UNKNOWN_MODEL_PRICE, known: false };
}

/** USD cost of one call. `cachedInputTokens` are part of `inputTokens` (OpenAI reports them that way). */
export function costUsd(model: string, inputTokens: number, cachedInputTokens: number, outputTokens: number): number {
  const { price } = priceFor(model);
  const cached = Math.min(Math.max(0, cachedInputTokens), Math.max(0, inputTokens));
  const fresh = Math.max(0, inputTokens) - cached;
  const usd = (fresh * price.input + cached * price.cachedInput + Math.max(0, outputTokens) * price.output) / 1_000_000;
  return Math.round(usd * 1e8) / 1e8;
}

/** Rough token count for budgeting before a call (~4 characters per token for English). */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
