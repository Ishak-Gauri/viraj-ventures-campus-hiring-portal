import { requireStaff } from "@/lib/auth";
import { evalModel, genModel, getSettings } from "@/lib/settings";
import { prisma } from "@/lib/db";
import { aiConfigured, effectiveModel } from "@/lib/ai/openai";
import { PageHeader } from "@/components/ui/card";
import { SettingsForm } from "./settings-form";
import { TestEmailForm } from "./test-email-form";
import { mailConfig, mailConfigured } from "@/lib/mail/mailer";

export const metadata = { title: "Settings" };
export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireStaff("settings.manage");

  const values = await getSettings();

  const ist = new Date(Date.now() + 5.5 * 3600_000);
  ist.setUTCHours(0, 0, 0, 0);

  const usedToday = await prisma.question.count({
    where: {
      source: "AI",
      createdAt: {
        gte: new Date(ist.getTime() - 5.5 * 3600_000),
      },
    },
  });

  const mail = mailConfig();

  const info = {
    keySet: aiConfigured(),
    usedToday,
    // The model really used (a substitute when the chosen one is not allowed for this key).
    genModel: effectiveModel(genModel(values)),
    evalModel: effectiveModel(evalModel(values)),
    envGen: process.env.OPENAI_MODEL_GENERATION || "gpt-4.1-mini",
    envEval: process.env.OPENAI_MODEL_EVALUATION || "gpt-4.1-mini",
    mailReady: mailConfigured(),
    mailFrom: mail.from,
    mailHost: mail.host,
  };

  return (
    <main className="w-full min-w-0 max-w-none space-y-6">
      <PageHeader
        title="Settings"
        description="Organisation details, candidate contact, test-security rules and AI (ChatGPT) controls."
      />

      {/* Main Settings Form */}
      <section className="w-full min-w-0 max-w-none">
        <SettingsForm values={values} info={info} />
      </section>

      {/* Test Email Section */}
      <section className="w-full min-w-0 max-w-none">
        <TestEmailForm ready={info.mailReady} />
      </section>
    </main>
  );
}
