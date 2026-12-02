import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Archive, XCircle, Trash2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { FormAlert } from "@/components/ui/form";
import { ConfirmSubmitButton, SubmitButton } from "@/components/ui/submit-button";
import { formatDateTime, titleCase } from "@/lib/utils";
import type { QuestionOption, RubricCriterion } from "@/lib/types";
import { QuestionForm } from "../question-form";
import { deleteQuestion, saveQuestion, singleStatusAction } from "../actions";

export const metadata = { title: "Question" };

export default async function QuestionPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ versioned?: string; saved?: string }> }) {
  await requireStaff("questions.manage");
  const { id } = await params;
  const sp = await searchParams;
  const roles = await prisma.jobRole.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  const q = await prisma.question.findUnique({
    where: { id },
    include: {
      jobRole: { select: { id: true, name: true } },
      createdBy: { select: { name: true } },
      pools: { select: { section: { select: { title: true, assessment: { select: { id: true, title: true, status: true } } } } } },
      _count: { select: { attemptQuestions: true } },
    },
  });
  if (!q) notFound();
  const ai = q.aiMeta as { model?: string; promptVersion?: string; generatedAt?: string; config?: Record<string, unknown> } | null;

  return (
    <>
      <PageHeader
        title={`Question · v${q.version}`}
        breadcrumb={q.jobRole ? <Link href={`/console/banks/${q.jobRole.id}`}>{q.jobRole.name} bank</Link> : <Link href="/console/questions">Question bank</Link>}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusBadge status={q.status} /> <StatusBadge status={q.source} /> Created by {q.createdBy?.name ?? "system"} · {formatDateTime(q.createdAt)} · used in {q._count.attemptQuestions} attempt(s)
          </span>
        }
        actions={
          <>
            {q.status !== "APPROVED" && (
              <form action={singleStatusAction.bind(null, q.id, "APPROVED")}>
                <SubmitButton variant="success"><CheckCircle2 className="h-4 w-4" /> Approve</SubmitButton>
              </form>
            )}
            {q.status !== "REJECTED" && q.status !== "ARCHIVED" && (
              <form action={singleStatusAction.bind(null, q.id, "REJECTED")}>
                <SubmitButton variant="outline"><XCircle className="h-4 w-4" /> Reject</SubmitButton>
              </form>
            )}
            {q.status !== "ARCHIVED" && (
              <form action={singleStatusAction.bind(null, q.id, "ARCHIVED")}>
                <SubmitButton variant="ghost"><Archive className="h-4 w-4" /> Archive</SubmitButton>
              </form>
            )}
            {q._count.attemptQuestions === 0 && q.pools.length === 0 && (
              <form action={deleteQuestion.bind(null, q.id)}>
                <ConfirmSubmitButton variant="ghost" message="Permanently delete this question?"><Trash2 className="h-4 w-4" /></ConfirmSubmitButton>
              </form>
            )}
          </>
        }
      />

      <div className="mb-6 space-y-3">
        {sp.versioned && <FormAlert tone="info">This question is used by a published assessment, so your edit was saved as a new draft version (v{q.version}). Approve it and add it to future assessments.</FormAlert>}
        {sp.saved && <FormAlert tone="success">Question saved as draft.</FormAlert>}
        {q.flags.length > 0 && (
          <FormAlert tone="info">
            Review flags: {q.flags.map((f) => <Badge key={f} tone="amber" className="mr-1">{titleCase(f)}</Badge>)}
          </FormAlert>
        )}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <QuestionForm
          action={saveQuestion.bind(null, q.id)}
          roles={roles}
          values={{
            jobRoleId: q.jobRoleId ?? "",
            type: q.type,
            stem: q.stem,
            options: (q.options as unknown as QuestionOption[] | null) ?? [],
            correctOptionIds: q.correctOptionIds,
            explanation: q.explanation ?? "",
            expectedAnswer: q.expectedAnswer ?? "",
            rubric: (q.rubric as unknown as RubricCriterion[] | null) ?? [],
            marks: q.marks,
            negativeMarks: q.negativeMarks,
            minWords: q.minWords,
            maxWords: q.maxWords,
            difficulty: q.difficulty,
            topic: q.topic,
            subject: q.subject ?? "",
            tags: q.tags,
            language: q.language,
          }}
        />
        <div className="space-y-4">
          <Card>
            <CardHeader title="Used in" />
            <CardBody className="space-y-2 text-sm">
              {q.pools.length === 0 ? (
                <p className="text-slate-500">Not in any assessment pool.</p>
              ) : (
                q.pools.map((p, i) => (
                  <Link key={i} href={`/console/assessments/${p.section.assessment.id}`} className="block rounded-lg border border-slate-200 p-2 hover:bg-slate-50">
                    <p className="font-medium">{p.section.assessment.title}</p>
                    <p className="text-xs text-slate-500">{p.section.title} · {titleCase(p.section.assessment.status)}</p>
                  </Link>
                ))
              )}
            </CardBody>
          </Card>
          {ai && (
            <Card>
              <CardHeader title="AI generation" />
              <CardBody className="space-y-1 text-xs text-slate-600">
                <p>Model: <b>{ai.model}</b></p>
                <p>Prompt: {ai.promptVersion}</p>
                <p>Generated: {formatDateTime(ai.generatedAt)}</p>
                {q.parentId && <p>Previous version: <Link className="text-brand-700 underline" href={`/console/questions/${q.parentId}`}>open</Link></p>}
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
