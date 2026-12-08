"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { getSettings, saveSettings } from "@/lib/settings";
import { mailConfigured, sendMail, verifyMail } from "@/lib/mail/mailer";
import { parseEmails, type Mail } from "@/lib/mail/templates";
import type { ActionState } from "@/lib/action-state";

const schema = z.object({
  companyName: z.string().trim().min(2).max(120),
  supportName: z.string().trim().max(120).default(""),
  supportEmail: z.union([z.literal(""), z.string().trim().email("Enter a valid email")]),
  supportPhone: z.string().trim().max(30).default(""),
  supportDesignation: z.string().trim().max(80).default(""),
  supportHours: z.string().trim().max(80).default(""),
  campusRequestsEnabled: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  tabSwitchPolicy: z.enum(["OFF", "WARN", "SUBMIT"]),
  tabSwitchWarnings: z.coerce.number().int().min(0).max(10),
  tabSwitchStrictFocus: z.preprocess((v) => v === "on" || v === "true", z.boolean()),

  aiGenerationEnabled: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  aiEvaluationEnabled: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  aiEvalMode: z.enum(["KEYWORD", "HYBRID", "AI"]).default("HYBRID"),
  aiGenerationModel: z.string().trim().max(60).regex(/^[a-zA-Z0-9._:-]*$/, "Model name can only contain letters, numbers, . _ : -").default(""),
  aiEvaluationModel: z.string().trim().max(60).regex(/^[a-zA-Z0-9._:-]*$/, "Model name can only contain letters, numbers, . _ : -").default(""),
  aiGenTemperature: z.coerce.number().min(0, "Generation temperature: 0–2").max(2, "Generation temperature: 0–2"),
  aiEvalTemperature: z.coerce.number().min(0, "Evaluation temperature: 0–1").max(1, "Evaluation temperature: 0–1"),
  aiMaxOutputTokens: z.coerce.number().int().min(1000, "Max output tokens: 1,000–32,000").max(32000, "Max output tokens: 1,000–32,000"),
  aiMaxPerDifficulty: z.coerce.number().int().min(1, "Questions per difficulty: 1–100").max(100, "Questions per difficulty: 1–100"),
  aiMaxPerRequest: z.coerce.number().int().min(1, "Questions per request: 1–200").max(200, "Questions per request: 1–200"),
  aiDailyQuestionLimit: z.coerce.number().int().min(0, "Daily limit: 0 (unlimited) – 100,000").max(100000, "Daily limit: 0 (unlimited) – 100,000"),
  aiDailyBudgetUsd: z.coerce.number().min(0, "Daily budget: 0 (no limit) – 10,000 USD").max(10000, "Daily budget: 0 (no limit) – 10,000 USD"),
  aiMonthlyBudgetUsd: z.coerce.number().min(0, "Monthly budget: 0 (no limit) – 100,000 USD").max(100000, "Monthly budget: 0 (no limit) – 100,000 USD"),
  aiMaxUploadMB: z.coerce.number().int().min(1, "Upload size: 1–50 MB").max(50, "Upload size: 1–50 MB"),
  aiDocContextChars: z.coerce.number().int().min(2000, "Text per AI call: 2,000–60,000 characters").max(60000, "Text per AI call: 2,000–60,000 characters"),
  aiMaxSourceChars: z.coerce.number().int().min(5000, "Document text: 5,000–200,000 characters").max(200000, "Document text: 5,000–200,000 characters"),
  aiReviewConfidence: z.coerce.number().min(0, "Review confidence: 0–1").max(1, "Review confidence: 0–1"),
  aiReviewSamplePercent: z.coerce.number().min(0, "QA sample: 0–100%").max(100, "QA sample: 0–100%"),

  emailCandidateRegistration: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  emailCandidateSubmission: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  emailTeamResults: z.preprocess((v) => v === "on" || v === "true", z.boolean()),
  teamEmails: z
    .string()
    .max(2000)
    .default("")
    .transform((v) => parseEmails(v).join(", ")),
});

export async function saveSettingsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff("settings.manage");
  const raw = Object.fromEntries(fd);
  const parsed = schema.safeParse({
    aiGenerationEnabled: "",
    aiEvaluationEnabled: "",
    tabSwitchStrictFocus: "",
    emailCandidateRegistration: "",
    emailCandidateSubmission: "",
    emailTeamResults: "",
    campusRequestsEnabled: "",
    ...raw,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid settings" };
  await saveSettings(parsed.data, user.id);
  await audit({ type: "STAFF", id: user.id }, "settings.updated", null, parsed.data);
  revalidatePath("/", "layout");
  return { ok: true, message: "Settings saved. Changes apply within 30 seconds on all servers." };
}

/** Settings → E-mail → "Send test e-mail": checks the SMTP login and sends one message right now. */
export async function sendTestEmail(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff("settings.manage");
  if (!mailConfigured()) return { error: "E-mail is not set up yet. Add SMTP_HOST, SMTP_USER, SMTP_PASS and MAIL_FROM to the server .env, then restart the app." };
  const s = await getSettings();
  const to = parseEmails(String(fd.get("testTo") ?? "")).slice(0, 1)[0] ?? user.email;
  const mail: Mail = {
    subject: `Test e-mail from ${s.companyName} recruitment console`,
    text: "E-mail is working. Candidates and the recruitment team will receive notifications from this address.",
    html: `<p style="font-family:Arial,sans-serif">E-mail is working ✅<br>Candidates and the recruitment team will receive notifications from this address.</p>`,
  };
  try {
    await verifyMail();
    await sendMail(to, mail, { tag: "test" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { error: `Could not send: ${msg.replace(/\s+/g, " ").slice(0, 300)}` };
  }
  await audit({ type: "STAFF", id: user.id }, "mail.test_sent", null, { to });
  return { ok: true, message: `Test e-mail sent to ${to}. If it is not in the inbox within a minute, check spam — and in the SES sandbox the address must be verified first.` };
}
