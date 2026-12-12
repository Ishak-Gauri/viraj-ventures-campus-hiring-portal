import Link from "next/link";
import { notFound } from "next/navigation";
import { BriefcaseBusiness, Clock, Layers, Pencil, Plus } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, PageHeader } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { stripMarkdown } from "@/components/rich-text";
import { PoolTable } from "../../pool-table";

export const metadata = { title: "Role questions" };
export const dynamic = "force-dynamic";
const LOCKED = ["PUBLISHED", "ACTIVE", "CLOSED"];

/** One job role of a drive: its test and every section's questions, 10 per page. */
export default async function RoleQuestionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ drive?: string; role?: string }>;
}) {
  await requireStaff("questions.manage");
  const { id } = await params;
  const sp = await searchParams;
  const [test, drive, driveRole] = await Promise.all([
    prisma.assessment.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        status: true,
        version: true,
        durationMinutes: true,
        passPercentage: true,
        jobRole: { select: { id: true, name: true } },
        sections: {
          orderBy: { order: "asc" },
          select: {
            id: true,
            title: true,
            questionCount: true,
            pool: {
              orderBy: { addedAt: "asc" },
              select: {
                question: {
                  select: { id: true, stem: true, type: true, difficulty: true, marks: true, status: true, _count: { select: { attemptQuestions: true } } },
                },
              },
            },
          },
        },
      },
    }),
    sp.drive ? prisma.drive.findUnique({ where: { id: sp.drive }, select: { id: true, name: true } }) : null,
    sp.role ? prisma.driveRole.findUnique({ where: { id: sp.role }, select: { title: true, _count: { select: { candidates: true } } } }) : null,
  ]);
  if (!test) notFound();
  const locked = LOCKED.includes(test.status);
  const total = test.sections.reduce((a, s) => a + s.pool.length, 0);
  const perCandidate = test.sections.reduce((a, s) => a + s.questionCount, 0);

  return (
    <>
      <PageHeader
        title={driveRole?.title ?? test.jobRole?.name ?? test.title}
        breadcrumb={<Link href="/console/questions/by-drive">Question bank{drive ? ` · ${drive.name}` : ""}</Link>}
        description={`Questions used by this role's test${drive ? ` in “${drive.name}”` : ""}. Click a question to edit it.`}
        actions={
          <>
            <LinkButton href={`/console/assessments/${test.id}`} variant="outline">
              <Pencil className="h-4 w-4" /> Open test
            </LinkButton>
            {!locked && (
              <LinkButton href={`/console/questions/new${test.jobRole ? `?role=${test.jobRole.id}` : ""}`}>
                <Plus className="h-4 w-4" /> Write a question
              </LinkButton>
            )}
          </>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ["Test", `${test.title} (v${test.version})`],
          ["Role bank", test.jobRole?.name ?? "—"],
          ["Test time", `${test.durationMinutes} min · pass ${test.passPercentage}%`],
          ["Questions", `${perCandidate} per candidate · ${total} in pools`],
          ["Candidates", driveRole ? String(driveRole._count.candidates) : "—"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{k}</p>
            <p className="mt-1 break-words text-sm font-semibold text-slate-900">{v}</p>
          </div>
        ))}
      </div>

      {locked && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <StatusBadge status={test.status} /> This test is live, so its questions are locked. To change them, open the test and make a new version.
        </div>
      )}

      <div className="space-y-6">
        {test.sections.length === 0 && (
          <Card className="p-8 text-center text-sm text-slate-500">
            This test has no sections yet. <Link href={`/console/assessments/${test.id}`} className="font-medium text-brand-700 hover:underline">Open the test</Link> to add them.
          </Card>
        )}
        {test.sections.map((s, i) => (
          <section key={s.id} id={`section-${s.id}`} className="scroll-mt-24">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-800">{i + 1}</span>
              <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
                <Layers className="h-4 w-4 text-slate-400" aria-hidden /> {s.title}
              </h2>
              <Badge tone="slate">
                each student gets {s.questionCount} of {s.pool.length}
              </Badge>
            </div>
            <PoolTable
              testId={test.id}
              sectionId={s.id}
              locked={locked}
              rows={s.pool.map(({ question: q }) => ({
                id: q.id,
                text: stripMarkdown(q.stem).slice(0, 300),
                type: q.type,
                difficulty: q.difficulty,
                marks: q.marks,
                status: q.status,
                used: q._count.attemptQuestions,
              }))}
            />
          </section>
        ))}
      </div>

      <p className="mt-6 flex items-center gap-2 text-xs text-slate-500">
        <BriefcaseBusiness className="h-3.5 w-3.5" aria-hidden /> <Clock className="h-3.5 w-3.5" aria-hidden />
        Role bank = all questions for a job role. Test = the paper made from that bank (time, sections, how many questions each student gets).
      </p>
    </>
  );
}
