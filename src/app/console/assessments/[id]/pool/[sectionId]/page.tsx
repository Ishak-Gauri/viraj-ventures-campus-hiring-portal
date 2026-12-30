import Link from "next/link";
import { assessmentIdFromParam } from "@/lib/assessment-slug";
import { notFound } from "next/navigation";
import type { Difficulty, Prisma, QuestionType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { titleCase } from "@/lib/utils";
import { Pagination, pageOf } from "@/components/pagination";
import { addToPool } from "../../../actions";
import { SelectAll } from "@/components/select-all";

export const metadata = { title: "Add questions" };

export default async function PoolPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; sectionId: string }>;
  searchParams: Promise<{ q?: string; subject?: string; type?: string; difficulty?: string; page?: string }>;
}) {
  await requireStaff("assessments.manage");
  const { sectionId } = await params;
  const id = await assessmentIdFromParam((await params).id, `/pool/${sectionId}`);
  const sp = await searchParams;
  const section = await prisma.section.findFirst({
    where: { id: sectionId, assessmentId: id },
    include: { assessment: { select: { title: true, slug: true, jobRoleId: true, jobRole: { select: { name: true } } } }, pool: { select: { questionId: true } } },
  });
  if (!section) notFound();

  const where: Prisma.QuestionWhereInput = {
    status: "APPROVED",
    jobRoleId: section.assessment.jobRoleId ?? "__no_role__",
    id: { notIn: section.pool.map((p) => p.questionId) },
    ...(sp.q ? { OR: [{ stem: { contains: sp.q, mode: "insensitive" } }, { topic: { contains: sp.q, mode: "insensitive" } }] } : {}),
    ...(sp.subject ? { subject: sp.subject } : {}),
    ...(sp.type && ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SUBJECTIVE"].includes(sp.type) ? { type: sp.type as QuestionType } : {}),
    ...(sp.difficulty && ["EASY", "MEDIUM", "HARD"].includes(sp.difficulty) ? { difficulty: sp.difficulty as Difficulty } : {}),
  };
  const page = pageOf(sp.page);
  const PAGE_SIZE = 50;
  const [rows, total] = await Promise.all([
    prisma.question.findMany({ where, orderBy: { updatedAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.question.count({ where }),
  ]);

  return (
    <>
      <PageHeader
        title={`Add questions to “${section.title}”`}
        breadcrumb={<Link href={`/console/assessments/${section.assessment.slug ?? id}#section-${sectionId}`}>{section.assessment.title}</Link>}
        description={section.assessment.jobRole ? `Showing approved questions from the “${section.assessment.jobRole.name}” bank only.` : "Assign a job role to this assessment first — questions are added only from that role\u2019s bank."}
      />
      <Card className="mb-4 p-4">
        <form method="get" className="grid gap-3 sm:grid-cols-5">
          <Input name="q" placeholder="Search…" defaultValue={sp.q} className="sm:col-span-2" aria-label="Search" />
          <Input name="subject" placeholder="Subject" defaultValue={sp.subject} aria-label="Subject" />
          <Select name="difficulty" defaultValue={sp.difficulty ?? ""} aria-label="Difficulty">
            <option value="">Any difficulty</option>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </Select>
          <div className="flex gap-2">
            <Select name="type" defaultValue={sp.type ?? ""} aria-label="Type">
              <option value="">Any type</option>
              <option value="SINGLE_CHOICE">Single choice</option>
              <option value="MULTIPLE_CHOICE">Multiple choice</option>
              <option value="TRUE_FALSE">True/False</option>
              <option value="SUBJECTIVE">Subjective</option>
            </Select>
            <Button type="submit" variant="secondary">Filter</Button>
          </div>
        </form>
      </Card>
      <Card>
        {rows.length === 0 ? (
          <EmptyState title="No approved questions match" description="Approve questions in the bank or change the filters." />
        ) : (
          <form action={addToPool.bind(null, id, sectionId)}>
            <Table>
              <THead>
                <tr>
                  <TH className="w-10 text-center"><SelectAll /></TH>
                  <TH>Question</TH>
                  <TH>Type</TH>
                  <TH>Difficulty</TH>
                  <TH>Marks</TH>
                </tr>
              </THead>
              <TBody>
                {rows.map((q) => (
                  <TR key={q.id}>
                    <TD><input type="checkbox" name="ids" value={q.id} className="h-4 w-4 accent-brand-700" aria-label="Select" /></TD>
                    <TD className="max-w-xl">
                      <p className="break-words text-slate-900">{q.stem}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{q.subject ? `${q.subject} · ` : ""}{q.topic} {q.source === "AI" && <Badge tone="violet">AI</Badge>}</p>
                    </TD>
                    <TD className="text-xs">{titleCase(q.type)}</TD>
                    <TD className="text-xs">{titleCase(q.difficulty)}</TD>
                    <TD className="tabular-nums">{q.marks}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
            <div className="flex justify-end border-t border-slate-100 p-4">
              <SubmitButton>Add selected to pool</SubmitButton>
            </div>
          </form>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ q: sp.q, subject: sp.subject, type: sp.type, difficulty: sp.difficulty }} />
      </Card>
    </>
  );
}
