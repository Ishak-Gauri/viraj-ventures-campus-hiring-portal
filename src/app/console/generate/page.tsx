import { requireStaff } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/card";
import { FormAlert } from "@/components/ui/form";
import { aiConfigured } from "@/lib/ai/openai";
import { genModel, getSettings } from "@/lib/settings";
import Link from "next/link";
import { GenerateForm } from "./generate-form";

export const metadata = { title: "AI question generator" };

export default async function GeneratePage() {
  await requireStaff("questions.generate");
  const settings = await getSettings();
  const roles = await prisma.jobRole.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  return (
    <>
      <PageHeader
        title="AI question generator"
        description="Generate draft questions with ChatGPT from a topic or from an uploaded PDF / Word document. Every generated question stays a Draft until an admin approves it."
      />
      {!aiConfigured() && (
        <div className="mb-6">
          <FormAlert>OPENAI_API_KEY is not set on the server, so generation is disabled.</FormAlert>
        </div>
      )}
      {!settings.aiGenerationEnabled && (
        <div className="mb-6">
          <FormAlert>AI question generation is switched off. Turn it on in <Link href="/console/settings" className="underline">Settings → AI</Link>.</FormAlert>
        </div>
      )}
      <p className="mb-4 text-xs text-slate-500">
        Model <b>{genModel(settings)}</b> · temperature {settings.aiGenTemperature} · up to {Math.min(settings.aiMaxPerDifficulty, settings.aiMaxPerRequest)} per batch,{" "}
        {settings.aiMaxPerRequest} per request{settings.aiDailyQuestionLimit ? `, ${settings.aiDailyQuestionLimit}/day` : ""} ·{" "}
        <Link href="/console/settings" className="font-medium text-brand-700 hover:underline">change in Settings</Link>
      </p>
      <GenerateForm roles={roles} defaultTemperature={settings.aiGenTemperature} />
    </>
  );
}
