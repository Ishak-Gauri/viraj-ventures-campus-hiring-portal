import Link from "next/link";
import { notFound } from "next/navigation";
import type { Difficulty, Prisma, QuestionStatus, QuestionType } from "@prisma/client";
import { ClipboardList, PenLine, Plus, Trash2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, CardBody, CardHeader, EmptyState, PageHeader, StatCard } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { ConfirmSubmitButton } from "@/components/ui/submit-button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination, pageOf } from "@/components/pagination";
import { SelectAll } from "@/components/select-all";
import { ConfirmButton } from "@/components/confirm-button";
import { stripMarkdown } from "@/components/rich-text";
import { formatDateTime, titleCase } from "@/lib/utils";
import { getSettings } from "@/lib/settings";
import { AiQuestionPanel } from "../../assessments/[id]/section-ai-fill";
import { bulkStatusAction } from "../../questions/actions";
import { RoleForm } from "../role-forms";
import { assignToRole, deleteRole, updateRole } from "../actions";

export const metadata = { title: "Role bank" };
const PAGE_SIZE = 25;

type SP = { q?: string; status?: string; type?: string; difficulty?: string; page?: string; tab?: string };

export default async function RoleBankPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  await requireStaff("banks.manage");
  const { id } = await params;
  const sp = await searchParams;
  const role = await prisma.jobRole.findUnique({ where: { id } });
  if (!role) notFound();
  const page = pageOf(sp.page);
  const tab = sp.tab === "unassigned" ? "unassigned" : "bank";

  const where: Prisma.QuestionWhereInput = {
    jobRoleId: tab === "unassigned" ? null : id,
    ...(sp.q ? { OR: [{ stem: { contains: sp.q, mode: "insensitive" } }, { topic: { contains: sp.q, mode: "insensitive" } }] } : {}),
    ...(sp.status && ["DRAFT", "APPROVED", "REJECTED", "ARCHIVED"].includes(sp.status) ? { status: sp.status as QuestionStatus } : { status: { not: "ARCHIVED" } }),
    ...(sp.type && ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SUBJECTIVE"].includes(sp.type) ? { type: sp.type as QuestionType } : {}),
    ...(sp.difficulty && ["EASY", "MEDIUM", "HARD"].includes(sp.difficulty) ? { difficulty: sp.difficulty as Difficulty } : {}),
  };

  const [rows, total, byStatus, byDiff, assessments, unassignedCount] = await Promise.all([
    prisma.question.findMany({ where, orderBy: { updatedAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.question.count({ where }),
    prisma.question.groupBy({ by: ["status"], where: { jobRoleId: id }, _count: { _all: true } }),
    prisma.question.groupBy({ by: ["difficulty"], where: { jobRoleId: id, status: "APPROVED" }, _count: { _all: true } }),
    prisma.assessment.findMany({
      where: { jobRoleId: id },
      orderBy: { updatedAt: "desc" },
      include: { _count: { select: { sections: true, attempts: true } } },
    }),
    prisma.question.count({ where: { jobRoleId: null, status: { not: "ARCHIVED" } } }),
  ]);
  const st = Object.fromEntries(byStatus.map((b) => [b.status, b._count._all])) as Record<string, number>;
  const df = Object.fromEntries(byDiff.map((b) => [b.difficulty, b._count._all])) as Record<string, number>;
  const params2 = { q: sp.q, status: sp.status, type: sp.type, difficulty: sp.difficulty, tab: tab === "unassigned" ? "unassigned" : undefined };

  return (
    <>
      <PageHeader
        title={`${role.name} — question bank`}
        breadcrumb={<Link href="/console/banks">Role banks</Link>}
        description={role.description ?? "Questions in this bank can only be used in assessments for this role."}
        actions={
          <>
            <LinkButton href={`/console/questions/new?role=${id}`} variant="outline">
              <PenLine className="h-4 w-4" /> Write question
            </LinkButton>
            <LinkButton href={`/console/assessments/new?role=${id}`}>
              <Plus className="h-4 w-4" /> New assessment for this role
            </LinkButton>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Approved questions" value={st.APPROVED ?? 0} tone="green" hint={`Easy ${df.EASY ?? 0} · Medium ${df.MEDIUM ?? 0} · Hard ${df.HARD ?? 0}`} />
        <StatCard label="Drafts to review" value={st.DRAFT ?? 0} tone="amber" />
        <StatCard label="Rejected" value={st.REJECTED ?? 0} tone="red" />
        <StatCard label="Assessments" value={assessments.length} tone="brand" />
      </div>

      <div className="mt-6">
        <AiQuestionPanel title="Add questions with AI" roleName={role.name} jobRoleId={id} subjectDefault={role.name} defaultTemperature={(await getSettings()).aiGenTemperature} />
      </div>

      {/* Questions */}
      <Card className="mt-6">
        <CardHeader
          title={tab === "unassigned" ? "Unassigned questions (no role)" : "Questions in this bank"}
          description={tab === "unassigned" ? "Select older questions and move them into this bank." : `${total} question(s) match the filters.`}
          actions={
            <div className="flex gap-2">
              <Link href={`/console/banks/${id}`} className={tab === "bank" ? "rounded-md bg-ink px-3 py-1.5 text-xs font-medium text-brand-300" : "rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200"}>
                This bank
              </Link>
              {unassignedCount > 0 && (
                <Link href={`/console/banks/${id}?tab=unassigned`} className={tab === "unassigned" ? "rounded-md bg-ink px-3 py-1.5 text-xs font-medium text-brand-300" : "rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200"}>
                  Assign unassigned ({unassignedCount})
                </Link>
              )}
            </div>
          }
        />
        <form method="get" className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-5">
          {tab === "unassigned" && <input type="hidden" name="tab" value="unassigned" />}
          <Input name="q" placeholder="Search text or topic" defaultValue={sp.q} className="lg:col-span-2" aria-label="Search" />
          <Select name="status" defaultValue={sp.status ?? ""} aria-label="Status">
            <option value="">Status: active</option>
            <option value="DRAFT">Draft</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="ARCHIVED">Archived</option>
          </Select>
          <Select name="difficulty" defaultValue={sp.difficulty ?? ""} aria-label="Difficulty">
            <option value="">Difficulty: any</option>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </Select>
          <div className="flex gap-2">
            <Select name="type" defaultValue={sp.type ?? ""} aria-label="Type">
              <option value="">Type: all</option>
              <option value="SINGLE_CHOICE">Single</option>
              <option value="MULTIPLE_CHOICE">Multiple</option>
              <option value="TRUE_FALSE">True/False</option>
              <option value="SUBJECTIVE">Subjective</option>
            </Select>
            <Button type="submit" variant="secondary">Filter</Button>
          </div>
        </form>

        {rows.length === 0 ? (
          <EmptyState title="No questions here yet" description="Use “Add questions with AI” above or “Write question”." />
        ) : (
          <form action={tab === "unassigned" ? assignToRole.bind(null, id) : bulkStatusAction}>
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-sm">
              <span className="text-slate-600">With selected:</span>
              {tab === "unassigned" ? (
                <Button type="submit" size="sm">Move into {role.name} bank</Button>
              ) : (
                <>
                  <Button type="submit" name="status" value="APPROVED" size="sm" variant="success">Approve</Button>
                  <Button type="submit" name="status" value="REJECTED" size="sm" variant="outline">Reject</Button>
                  <Button type="submit" name="status" value="ARCHIVED" size="sm" variant="ghost">Archive</Button>
                  <ConfirmButton
                    name="status"
                    value="DELETE"
                    message="Delete the selected questions? Questions already used in a test are archived instead (results stay intact)."
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    Delete
                  </ConfirmButton>
                </>
              )}
            </div>
            <Table className="min-w-[860px]">
              <THead>
                <tr>
                  <TH className="w-10 text-center"><SelectAll /></TH>
                  <TH>Question</TH>
                  <TH>Type</TH>
                  <TH>Difficulty</TH>
                  <TH className="text-right">Marks</TH>
                  <TH>Status</TH>
                  <TH>Updated</TH>
                </tr>
              </THead>
              <TBody>
                {rows.map((q) => (
                  <TR key={q.id}>
                    <TD className="text-center">
                      <input type="checkbox" name="ids" value={q.id} aria-label="Select question" className="h-4 w-4 accent-brand-600" />
                    </TD>
                    <TD>
                      <Link href={`/console/questions/${q.id}`} className="font-medium text-slate-900 hover:text-brand-700">{stripMarkdown(q.stem)}</Link>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        {q.subject && <span>{q.subject} ·</span>} {q.topic}
                        {q.source === "AI" && <Badge tone="violet">AI</Badge>}
                        {q.flags.length > 0 && <Badge tone="amber">{q.flags.map(titleCase).join(", ")}</Badge>}
                      </p>
                    </TD>
                    <TD className="whitespace-nowrap text-xs">{titleCase(q.type)}</TD>
                    <TD><Badge tone={q.difficulty === "EASY" ? "green" : q.difficulty === "HARD" ? "red" : "amber"}>{titleCase(q.difficulty)}</Badge></TD>
                    <TD className="text-right tabular-nums">{q.marks}</TD>
                    <TD><StatusBadge status={q.status} /></TD>
                    <TD className="whitespace-nowrap text-xs">{formatDateTime(q.updatedAt)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </form>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={params2} />
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader
            title="Assessments for this role"
            actions={
              <LinkButton href={`/console/assessments/new?role=${id}`} size="sm">
                <Plus className="h-4 w-4" /> New assessment
              </LinkButton>
            }
          />
          {assessments.length === 0 ? (
            <EmptyState title="No assessments yet" description="Create one — it can use only this role's questions." />
          ) : (
            <Table className="min-w-[560px]">
              <THead>
                <tr>
                  <TH>Assessment</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Sections</TH>
                  <TH className="text-right">Attempts</TH>
                </tr>
              </THead>
              <TBody>
                {assessments.map((a) => (
                  <TR key={a.id}>
                    <TD>
                      <Link href={`/console/assessments/${a.id}`} className="flex items-center gap-2 font-medium text-slate-900 hover:text-brand-700">
                        <ClipboardList className="h-4 w-4 text-slate-400" /> {a.title}
                      </Link>
                      <p className="text-xs text-slate-500">Version {a.version} · {a.durationMinutes} min</p>
                    </TD>
                    <TD><StatusBadge status={a.status} /></TD>
                    <TD className="text-right tabular-nums">{a._count.sections}</TD>
                    <TD className="text-right tabular-nums">{a._count.attempts}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
        <Card>
          <CardHeader title="Role details" />
          <CardBody className="space-y-4">
            <RoleForm action={updateRole.bind(null, id)} values={{ name: role.name, description: role.description ?? "", active: role.active }} submitLabel="Save role" />
            {(st.APPROVED ?? 0) + (st.DRAFT ?? 0) + (st.REJECTED ?? 0) === 0 && assessments.length === 0 && (
              <form action={deleteRole.bind(null, id)} className="border-t border-slate-200 pt-4">
                <ConfirmSubmitButton variant="ghost" message={`Delete the empty role "${role.name}"?`}>
                  <Trash2 className="h-4 w-4" /> Delete empty role
                </ConfirmSubmitButton>
              </form>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
