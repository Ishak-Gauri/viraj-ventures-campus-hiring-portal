import Link from "next/link";
import { assessmentIdFromParam } from "@/lib/assessment-slug";
import { notFound } from "next/navigation";
import { Shuffle } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { loadBlueprint } from "@/lib/blueprint";
import { buildQuestionSet, type AssignedQuestion } from "@/lib/randomize";
import type { Question } from "@prisma/client";
import { Card, CardBody, PageHeader } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { FormAlert } from "@/components/ui/form";
import { cn, titleCase } from "@/lib/utils";
import { RichText } from "@/components/rich-text";
import type { QuestionOption, RubricCriterion } from "@/lib/types";

export const metadata = { title: "Preview" };

type PQ = Omit<Question, "options"> & { options: QuestionOption[] };

export default async function PreviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ v?: string }> }) {
  await requireStaff("assessments.manage");
  const variant = Math.max(1, Number((await searchParams).v) || 1);
  const id = await assessmentIdFromParam((await params).id, `/preview${variant > 1 ? `?v=${variant}` : ""}`);
  const a = await prisma.assessment.findUnique({ where: { id }, select: { title: true, slug: true } });
  if (!a) notFound();

  const bp = await loadBlueprint(id, { fresh: true });
  let set: AssignedQuestion<PQ>[] = [];
  let error: string | null = null;
  try {
    set = buildQuestionSet(
      bp.sections.map((s) => ({ ...s, pool: s.pool.map((q): PQ => ({ ...q, options: (q.options as unknown as QuestionOption[] | null) ?? [] })) })),
      { seed: `preview-${id}-${variant}`, shuffleQuestions: bp.shuffleQuestions, shuffleOptions: bp.shuffleOptions },
    );
  } catch (e) {
    error = e instanceof Error ? e.message : "Cannot build a question set";
  }
  const titles = new Map(bp.sections.map((s) => [s.id, s.title]));
  const total = set.reduce((x, q) => x + q.question.marks, 0);

  return (
    <>
      <PageHeader
        title={`Preview — sample candidate #${variant}`}
        breadcrumb={<Link href={`/console/assessments/${a.slug ?? id}`}>{a.title}</Link>}
        description={`Shows exactly what a candidate would receive (with answer keys for you). ${set.length} questions · ${total} marks · ${bp.durationMinutes} min. No candidate data is created.`}
        actions={
          <LinkButton href={`?v=${variant + 1}`} variant="outline">
            <Shuffle className="h-4 w-4" /> Next sample variant
          </LinkButton>
        }
      />
      {error && <div className="mb-6"><FormAlert>{error}</FormAlert></div>}
      <div className="space-y-4">
        {set.map((item, i) => {
          const q = item.question;
          const byId = new Map(q.options.map((o) => [o.id, o]));
          const rubric = (q.rubric as unknown as RubricCriterion[] | null) ?? [];
          return (
            <Card key={q.id}>
              <CardBody>
                <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
                  <Badge tone="brand">{titles.get(item.sectionId)}</Badge>
                  <span className="font-semibold text-slate-900">Q{i + 1}</span>
                  <span className="text-slate-500">{titleCase(q.type)} · {titleCase(q.difficulty)} · {q.marks} mark(s)</span>
                </div>
                <RichText text={q.stem} className="text-slate-900" />
                {q.type !== "SUBJECTIVE" ? (
                  <ol className="mt-3 space-y-1.5">
                    {item.optionOrder.map((oid, j) => {
                      const o = byId.get(oid)!;
                      const correct = q.correctOptionIds.includes(oid);
                      return (
                        <li key={oid} className={cn("rounded-md border px-3 py-2 text-sm", correct ? "border-emerald-300 bg-emerald-50 text-emerald-900" : "border-slate-200")}>
                          <b className="mr-2">{"ABCDEFGH"[j]}.</b>
                          {o.text} {correct && <span className="ml-1 text-xs font-semibold">✓ correct</span>}
                        </li>
                      );
                    })}
                  </ol>
                ) : (
                  <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm">
                    {q.expectedAnswer && <p className="whitespace-pre-wrap"><b>Expected:</b> {q.expectedAnswer}</p>}
                    {rubric.length > 0 && (
                      <ul className="mt-2 list-disc pl-5">
                        {rubric.map((r, k) => <li key={k}>{r.criterion} — {r.maxMarks}{r.description ? `: ${r.description}` : ""}</li>)}
                      </ul>
                    )}
                  </div>
                )}
              </CardBody>
            </Card>
          );
        })}
      </div>
    </>
  );
}
