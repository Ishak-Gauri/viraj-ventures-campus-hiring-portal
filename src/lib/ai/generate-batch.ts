import { prisma } from "../db";
import { invalidateBlueprint } from "../blueprint";
import type { DifficultyT } from "../types";
import { generateQuestions, type GenerateConfig, type GenerateResult } from "./generate-questions";
import { getSettings, type AppSettings } from "../settings";
import { recordSkippedAiCall } from "./usage";
import { indexDocument } from "./doc-chunker";
import { pickContext } from "./doc-retrieval";

export interface PlanItem {
  difficulty: DifficultyT;
  count: number;
}

/**
 * Read a difficulty plan from request fields:
 *  difficulty = EASY|MEDIUM|HARD (+ count)  → single batch
 *  difficulty = MIX (+ easy, medium, hard)  → one batch per difficulty
 */
export function readPlan(
  f: Record<string, unknown>,
  limits: Pick<AppSettings, "aiMaxPerDifficulty" | "aiMaxPerRequest"> = { aiMaxPerDifficulty: 25, aiMaxPerRequest: 50 },
): PlanItem[] | { error: string } {
  const d = String(f.difficulty ?? "MEDIUM");
  const per = limits.aiMaxPerDifficulty;
  const raw = (v: unknown) => Math.max(0, Math.floor(Number(v) || 0));
  if (d === "MIX") {
    const plan = (["EASY", "MEDIUM", "HARD"] as DifficultyT[])
      .map((k) => ({ difficulty: k, count: raw(f[k.toLowerCase()]) }))
      .filter((p) => p.count > 0);
    if (!plan.length) return { error: "Enter how many Easy / Medium / Hard questions to generate." };
    if (plan.some((p) => p.count > per)) return { error: `Up to ${per} questions per difficulty (limit set in Settings → AI).` };
    if (plan.reduce((a, p) => a + p.count, 0) > limits.aiMaxPerRequest)
      return { error: `Generate up to ${limits.aiMaxPerRequest} questions at a time (limit set in Settings → AI).` };
    return plan;
  }
  if (!["EASY", "MEDIUM", "HARD"].includes(d)) return { error: "Choose a difficulty." };
  const count = raw(f.count);
  if (!count) return { error: `Enter the number of questions (1–${Math.min(per, limits.aiMaxPerRequest)}).` };
  if (count > Math.min(per, limits.aiMaxPerRequest))
    return { error: `Up to ${Math.min(per, limits.aiMaxPerRequest)} questions per batch (limit set in Settings → AI).` };
  return [{ difficulty: d as DifficultyT, count }];
}

/** Start of today in India (IST) — the daily AI quota resets at midnight IST. */
function startOfTodayIST() {
  const now = Date.now() + 5.5 * 3600_000;
  const d = new Date(now);
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() - 5.5 * 3600_000);
}

/** Throws if AI generation is switched off or the daily quota would be exceeded. */
export async function assertAiQuota(requested: number) {
  const s = await getSettings();
  if (!s.aiGenerationEnabled) throw new Error("AI question generation is switched off in Settings → AI.");
  if (s.aiDailyQuestionLimit > 0) {
    const used = await prisma.question.count({ where: { source: "AI", createdAt: { gte: startOfTodayIST() } } });
    const left = Math.max(0, s.aiDailyQuestionLimit - used);
    if (requested > left)
      throw new Error(`Daily AI limit reached: ${used}/${s.aiDailyQuestionLimit} questions generated today, ${left} left. Change it in Settings → AI.`);
  }
}

/** One AI call should not produce too many questions — big counts are split into chunks. */
const CHUNK = 15;

export interface BatchResult extends GenerateResult {
  attached: number;
  approved: number;
  /** Approved bank questions added to the section instead of generating new ones. */
  reused: number;
  /** For documents: which part of the file each AI call received (RAG). */
  context?: string[];
}

/** Run each plan item, then optionally add the new questions to a section pool and approve them. */
export async function generateBatch(
  baseIn: Omit<GenerateConfig, "difficulty" | "count">,
  plan: PlanItem[],
  userId: string,
  opts: { sectionId?: string; autoApprove?: boolean; reuseBank?: boolean } = {},
): Promise<BatchResult> {
  let base = baseIn;
  let section: { id: string; assessmentId: string } | null = null;
  let jobRoleId = base.jobRoleId || "";
  if (opts.sectionId) {
    const s = await prisma.section.findUnique({
      where: { id: opts.sectionId },
      select: { id: true, assessmentId: true, assessment: { select: { status: true, jobRoleId: true } } },
    });
    if (!s) throw new Error("Section not found.");
    if (!["DRAFT", "REVIEW"].includes(s.assessment.status)) throw new Error("This assessment is published. Create a new version to add questions.");
    if (!s.assessment.jobRoleId) throw new Error("Assign a job role to this assessment first (Settings → Job role).");
    jobRoleId = s.assessment.jobRoleId; // questions always go into the assessment's role bank
    section = { id: s.id, assessmentId: s.assessmentId };
  }
  if (!jobRoleId) throw new Error("Choose the job role (question bank) to generate for.");
  const role = await prisma.jobRole.findUnique({ where: { id: jobRoleId }, select: { id: true, name: true, description: true } });
  if (!role) throw new Error("Job role not found.");
  base = {
    ...base,
    jobRoleId: role.id,
    jobRole: role.name,
    context: [role.description ? `Role description: ${role.description}` : "", base.context].filter(Boolean).join("\n"),
  };

  const out: BatchResult = { created: [], rejected: [], model: "", attached: 0, approved: 0, reused: 0 };

  // Bank first: when filling a section, use matching APPROVED questions already in the role bank
  // (same topic, type, marks and difficulty, not yet in this section, least-used first) and ask
  // the AI only for what is still missing. Not for document-based generation.
  let todo = plan;
  if (section && opts.reuseBank !== false && !base.sourceText) {
    const taken = new Set((await prisma.sectionQuestion.findMany({ where: { sectionId: section.id }, select: { questionId: true } })).map((x) => x.questionId));
    const reuseIds: string[] = [];
    todo = [];
    for (const p of plan) {
      const found = await prisma.question.findMany({
        where: {
          jobRoleId: role.id,
          status: "APPROVED",
          type: base.type,
          marks: base.marks,
          difficulty: p.difficulty,
          topic: { equals: base.topic, mode: "insensitive" },
          id: { notIn: [...taken, ...reuseIds] },
        },
        select: { id: true, flags: true },
        orderBy: [{ usageCount: "asc" }, { createdAt: "asc" }],
        take: p.count + 50,
      });
      // Skip flagged questions. Filtered here, not in SQL: an unset `flags` column is NULL in the
      // database, which Prisma's `isEmpty` filter does not match.
      const clean = found.filter((q) => !q.flags?.length).slice(0, p.count);
      reuseIds.push(...clean.map((q) => q.id));
      if (p.count - clean.length > 0) todo.push({ ...p, count: p.count - clean.length });
    }
    if (reuseIds.length) {
      const res = await prisma.sectionQuestion.createMany({
        data: reuseIds.map((questionId) => ({ sectionId: section!.id, questionId })),
        skipDuplicates: true,
      });
      out.reused = res.count;
      out.attached += res.count;
      invalidateBlueprint(section.assessmentId);
      await recordSkippedAiCall({
        operation: "QUESTION_GENERATION",
        model: "bank",
        userId,
        note: `reused ${res.count} approved bank question(s) instead of generating`,
      });
    }
  }

  if (todo.length) await assertAiQuota(todo.reduce((a, p) => a + p.count, 0));

  // RAG for documents: index the file once (chunks + BM25), then each AI call gets only the chunks
  // that match the topic — and different chunks from the previous call — instead of the whole file.
  const settings = await getSettings();
  const doc = base.sourceText ? await indexDocument(base.sourceText) : null;
  const used = new Set<number>();
  const query = [base.topic, base.subject, base.jobRole].filter(Boolean).join(" ");
  out.context = [];

  for (const p of todo) {
    for (let left = p.count; left > 0; left -= CHUNK) {
      const ctx = doc ? pickContext(doc, query, settings.aiDocContextChars, used) : null;
      if (ctx) out.context.push(ctx.note);
      const r = await generateQuestions(
        { ...base, ...(ctx ? { sourceText: ctx.text, sourceIsExcerpt: ctx.isExcerpt } : {}), difficulty: p.difficulty, count: Math.min(CHUNK, left) },
        userId,
      );
      out.created.push(...r.created);
      out.rejected.push(...r.rejected);
      out.model = r.model;
    }
  }
  const ids = out.created.map((q) => q.id);
  if (ids.length && opts.autoApprove) {
    const res = await prisma.question.updateMany({
      where: { id: { in: ids } },
      data: { status: "APPROVED", approvedById: userId, approvedAt: new Date() },
    });
    out.approved = res.count;
  }
  if (ids.length && section) {
    const res = await prisma.sectionQuestion.createMany({
      data: ids.map((questionId) => ({ sectionId: section!.id, questionId })),
      skipDuplicates: true,
    });
    out.attached += res.count;
    invalidateBlueprint(section.assessmentId);
  }
  return out;
}
