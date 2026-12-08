import { Prisma } from "@prisma/client";
import { prisma } from "./db";

export type TabSwitchPolicy = "OFF" | "WARN" | "SUBMIT";
/** How written answers are marked: KEYWORD = no AI at all, HYBRID = keywords for clear cases + AI for the rest, AI = always AI. */
export type EvalMode = "KEYWORD" | "HYBRID" | "AI";

export interface AppSettings {
  companyName: string;
  supportName: string;
  supportEmail: string;
  supportPhone: string;
  supportDesignation: string; // e.g. "HR Manager" — shown under the contact name
  supportHours: string; // e.g. "Mon–Sat, 10 am – 6 pm IST"
  campusRequestsEnabled: boolean; // show the "Request a campus drive" form for colleges
  tabSwitchPolicy: TabSwitchPolicy; // OFF = ignore, WARN = allow N warnings then submit, SUBMIT = submit at first switch
  tabSwitchWarnings: number;
  tabSwitchStrictFocus: boolean; // also count clicking outside the browser window (not only tab switch / minimise)

  // ── AI (ChatGPT) controls ──
  aiGenerationEnabled: boolean;
  aiEvaluationEnabled: boolean;
  aiEvalMode: EvalMode;
  aiGenerationModel: string; // "" = use OPENAI_MODEL_GENERATION from .env
  aiEvaluationModel: string; // "" = use OPENAI_MODEL_EVALUATION from .env
  aiGenTemperature: number; // 0–2  (higher = more varied questions)
  aiEvalTemperature: number; // 0–1  (0 = most consistent marking)
  aiMaxOutputTokens: number; // per AI call
  aiMaxPerDifficulty: number; // questions per difficulty per request
  aiMaxPerRequest: number; // total questions per request
  aiDailyQuestionLimit: number; // AI questions per day (0 = unlimited)
  aiDailyBudgetUsd: number; // max OpenAI spend per day in USD (0 = no limit) — resets at midnight IST
  aiMonthlyBudgetUsd: number; // max OpenAI spend per calendar month in USD (0 = no limit)
  aiMaxUploadMB: number; // PDF/Word upload size
  aiMaxSourceChars: number; // document text read from an upload (whole file is indexed up to this)
  aiDocContextChars: number; // document text sent per AI call — only the chunks that match the topic
  aiReviewConfidence: number; // 0–1: below this the AI mark goes to the review queue
  aiReviewSamplePercent: number; // % of AI marks randomly sent for human QA

  // ── E-mail (Amazon SES via SMTP; login details live in .env) ──
  emailCandidateRegistration: boolean; // candidate gets "Registration confirmed" with their Candidate ID
  emailCandidateSubmission: boolean; // candidate gets "Test submitted"
  emailTeamResults: boolean; // recruitment team gets every candidate's result with section marks
  teamEmails: string; // recruitment team addresses, comma separated
}

export const DEFAULT_SETTINGS: AppSettings = {
  companyName: process.env.COMPANY_NAME || "Viraaj Ventures",
  supportName: process.env.SUPPORT_NAME || "Recruitment Team",
  supportEmail: process.env.SUPPORT_EMAIL || "",
  supportPhone: process.env.SUPPORT_PHONE || "",
  supportDesignation: "",
  supportHours: "",
  campusRequestsEnabled: true,
  tabSwitchPolicy: "SUBMIT",
  tabSwitchWarnings: 2,
  tabSwitchStrictFocus: false,

  aiGenerationEnabled: true,
  aiEvaluationEnabled: true,
  aiEvalMode: (["KEYWORD", "HYBRID", "AI"].includes(process.env.AI_EVAL_MODE ?? "") ? process.env.AI_EVAL_MODE : "HYBRID") as EvalMode,
  aiGenerationModel: "",
  aiEvaluationModel: "",
  aiGenTemperature: 0.7,
  aiEvalTemperature: 0,
  aiMaxOutputTokens: 8000,
  aiMaxPerDifficulty: 25,
  aiMaxPerRequest: 50,
  aiDailyQuestionLimit: 500,
  aiDailyBudgetUsd: Number(process.env.AI_DAILY_BUDGET_USD ?? 0),
  aiMonthlyBudgetUsd: Number(process.env.AI_MONTHLY_BUDGET_USD ?? 0),
  aiMaxUploadMB: 15,
  aiMaxSourceChars: 60000,
  aiDocContextChars: 12000,
  aiReviewConfidence: Number(process.env.AI_REVIEW_CONFIDENCE_THRESHOLD ?? 0.7),
  aiReviewSamplePercent: Number(process.env.AI_REVIEW_SAMPLE_PERCENT ?? 5),

  emailCandidateRegistration: true,
  emailCandidateSubmission: true,
  emailTeamResults: true,
  teamEmails: process.env.RECRUITMENT_TEAM_EMAILS || "",
};

/** Model actually used (Settings override, else .env default). */
export function genModel(s: AppSettings) {
  return s.aiGenerationModel.trim() || process.env.OPENAI_MODEL_GENERATION || "gpt-4.1-mini";
}
export function evalModel(s: AppSettings) {
  return s.aiEvaluationModel.trim() || process.env.OPENAI_MODEL_EVALUATION || "gpt-4.1-mini";
}

const KEY = "app";
const TTL = 30_000;
let cache: { at: number; value: AppSettings } | null = null;

/** Settings from DB merged over defaults. Cached 30s per process (cheap under exam load). */
export async function getSettings(): Promise<AppSettings> {
  if (cache && Date.now() - cache.at < TTL) return cache.value;
  let stored: Partial<AppSettings> = {};
  try {
    const row = await prisma.setting.findUnique({ where: { key: KEY } });
    stored = (row?.value as Partial<AppSettings> | null) ?? {};
  } catch {
    /* table may not exist yet before migration */
  }
  const value = { ...DEFAULT_SETTINGS, ...stored };
  cache = { at: Date.now(), value };
  return value;
}

export async function saveSettings(value: AppSettings, userId: string) {
  await prisma.setting.upsert({
    where: { key: KEY },
    update: { value: value as unknown as Prisma.InputJsonValue, updatedBy: userId },
    create: { key: KEY, value: value as unknown as Prisma.InputJsonValue, updatedBy: userId },
  });
  cache = { at: Date.now(), value };
}
