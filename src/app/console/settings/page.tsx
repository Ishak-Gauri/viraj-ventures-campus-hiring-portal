import { requireStaff } from "@/lib/auth";
import { evalModel, genModel, getSettings } from "@/lib/settings";
import { prisma } from "@/lib/db";
import { aiConfigured } from "@/lib/ai/openai";
import { PageHeader } from "@/components/ui/card";
import { SettingsForm } from "./settings-form";
import { TestEmailForm } from "./test-email-form";
import { mailConfig, mailConfigured } from "@/lib/mail/mailer";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireStaff("settings.manage");
  const values = await getSettings();
  const ist = new Date(Date.now() + 5.5 * 3600_000);
  ist.setUTCHours(0, 0, 0, 0);
  const usedToday = await prisma.question.count({ where: { source: "AI", createdAt: { gte: new Date(ist.getTime() - 5.5 * 3600_000) } } });
  const info = {
    keySet: aiConfigured(),
    usedToday,
    genModel: genModel(values),
    evalModel: evalModel(values),
    envGen: process.env.OPENAI_MODEL_GENERATION || "gpt-4.1-mini",
    envEval: process.env.OPENAI_MODEL_EVALUATION || "gpt-4.1-mini",
    mailReady: mailConfigured(),
    mailFrom: mailConfig().from,
    mailHost: mailConfig().host,
  };
  return (
    <>
      <PageHeader title="Settings" description="Organisation details, candidate contact, test-security rules and AI (ChatGPT) controls." />
      <div className="max-w-4xl">
        <SettingsForm values={values} info={info} />
        <TestEmailForm ready={info.mailReady} />
      </div>
    </>
  );
}
