import { z } from "zod";

const schema = z.object({
  APP_URL: z.string().url().default("http://localhost:3000"),
  APP_NAME: z.string().default("Campus Recruitment"),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters"),
  CANDIDATE_SECRET: z.string().min(32, "CANDIDATE_SECRET must be at least 32 characters"),
  DATABASE_URL: z.string().min(1),

  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL_GENERATION: z.string().default("gpt-4.1-mini"),
  OPENAI_MODEL_EVALUATION: z.string().default("gpt-4.1-mini"),
  OPENAI_CONCURRENCY: z.coerce.number().int().min(1).default(8),
  OPENAI_TIMEOUT_MS: z.coerce.number().int().min(1000).default(60000),
  OPENAI_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  // Cloudflare AI Gateway (optional): https://gateway.ai.cloudflare.com/v1/{account_id}/{gateway_id}/openai
  AI_GATEWAY_URL: z.union([z.literal(""), z.string().url()]).default(""),
  // Token for an "Authenticated Gateway" (sent as cf-aig-authorization). Leave empty if not enabled.
  CF_AIG_TOKEN: z.string().default(""),
  AI_REVIEW_CONFIDENCE_THRESHOLD: z.coerce.number().min(0).max(1).default(0.7),
  AI_REVIEW_SAMPLE_PERCENT: z.coerce.number().min(0).max(100).default(5),


  COMPANY_NAME: z.string().default("Viraaj Ventures"),
  SUPPORT_NAME: z.string().default("Recruitment Team"),
  SUPPORT_EMAIL: z.string().default(""),
  SUPPORT_PHONE: z.string().default(""),

  SUBMIT_GRACE_SECONDS: z.coerce.number().int().min(0).max(120).default(10),
  WORKER_POLL_MS: z.coerce.number().int().min(100).default(1000),
  WORKER_CONCURRENCY: z.coerce.number().int().min(1).default(10),
});

export type Env = z.infer<typeof schema>;

let cached: Env | null = null;

/** Validated environment. Parsed lazily so `next build` works without secrets. */
export function env(): Env {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      const msg = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
      throw new Error(`Invalid environment configuration — ${msg}`);
    }
    cached = parsed.data;
  }
  return cached;
}