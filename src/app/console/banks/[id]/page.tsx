import Link from "next/link";
import { notFound } from "next/navigation";
import type { Difficulty, Prisma, QuestionSource, QuestionStatus, QuestionType } from "@prisma/client";
import { ClipboardList, PenLine, Plus, Power, Sparkles, Trash2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { FormAlert, Input, Select } from "@/components/ui/form";
import { ConfirmSubmitButton } from "@/components/ui/submit-button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination, pageOf } from "@/components/pagination";
import { SelectAll } from "@/components/select-all";
import { ConfirmButton } from "@/components/confirm-button";
import { stripMarkdown } from "@/components/rich-text";
import { formatDateTime, titleCase } from "@/lib/utils";
import { getSettings } from "@/lib/settings";
import { AiQuestionPanel } from "../../assessments/[id]/section-ai-fill";
import { RoleForm } from "../role-forms";
import { assignToRole, bankBulkAction, bankRowAction, deleteRole, updateRole } from "../actions";

export const metadata = { title: "Role bank" };
const SIZES = [6, 25, 50, 100];
const TABS = [
  { value: "active", label: "Active", status: "APPROVED" },
  { value: "draft", label: "Drafts", status: "DRAFT" },
  { value: "rejected", label: "Rejected", status: "REJECTED" },
  { value: "inactive", label: "Inactive", status: "ARCHIVED" },
  { value: "all", label: "All", status: null },
] as const;

type SP = { q?: string; view?: string; type?: string; difficulty?: string; source?: string; page?: string; size?: string; tab?: string; notice?: string };

export default async function RoleBankPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  await requireStaff("banks.manage");
  const { id } = await params;
  const sp = await searchParams;
  const role = await prisma.jobRole.findUnique({ where: { id } });
  if (!role) notFound();
  const page = pageOf(sp.page);
  const size = SIZES.includes(Number(sp.size)) ? Number(sp.size) : SIZES[0];
  const unassignedTab = sp.tab === "unassigned";
  const view = TABS.find((t) => t.value === sp.view) ?? TABS[0];
  const q = (sp.q ?? "").trim().slice(0, 200);

  const filters: Prisma.QuestionWhereInput = {
    ...(q ? { OR: [{ stem: { contains: q, mode: "insensitive" } }, { topic: { contains: q, mode: "insensitive" } }, { subject: { contains: q, mode: "insensitive" } }] } : {}),
    ...(sp.type && ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SUBJECTIVE"].includes(sp.type) ? { type: sp.type as QuestionType } : {}),
    ...(sp.difficulty && ["EASY", "MEDIUM", "HARD"].includes(sp.difficulty) ? { difficulty: sp.difficulty as Difficulty } : {}),
    ...(sp.source === "AI" || sp.source === "MANUAL" ? { source: sp.source as QuestionSource } : {}),
  };
  const where: Prisma.QuestionWhereInput = unassignedTab
    ? { jobRoleId: null, status: { not: "ARCHIVED" }, ...filters }
    : { jobRoleId: id, ...(view.status ? { status: view.status as QuestionStatus } : {}), ...filters };

  const [rows, total, byStatus, byDiff, assessments, unassignedCount, settings] = await Promise.all([
    prisma.question.findMany({ where, orderBy: { updatedAt: "desc" }, skip: (page - 1) * size, take: size }),
    prisma.question.count({ where }),
    prisma.question.groupBy({ by: ["status"], where: { jobRoleId: id, ...filters }, _count: { _all: true } }),
    prisma.question.groupBy({ by: ["difficulty"], where: { jobRoleId: id, status: "APPROVED" }, _count: { _all: true } }),
    prisma.assessment.findMany({
      where: { jobRoleId: id },
      orderBy: { updatedAt: "desc" },
      take: 50,
      include: { _count: { select: { sections: true, attempts: true } } },
    }),
    prisma.question.count({ where: { jobRoleId: null, status: { not: "ARCHIVED" } } }),
    getSettings(),
  ]);
  const st = Object.fromEntries(byStatus.map((b) => [b.status, b._count._all])) as Record<string, number>;
  const df = Object.fromEntries(byDiff.map((b) => [b.difficulty, b._count._all])) as Record<string, number>;
  const tabCount = (t: (typeof TABS)[number]) => (t.status ? (st[t.status] ?? 0) : Object.values(st).reduce((a, b) => a + b, 0));
  const bankTotal = Object.values(st).reduce((a, b) => a + b, 0);
  const keep = {
    q: q || undefined,
    view: view.value === "active" ? undefined : view.value,
    type: sp.type || undefined,
    difficulty: sp.difficulty || undefined,
    source: sp.source || undefined,
    size: size === SIZES[0] ? undefined : String(size),
    tab: unassignedTab ? "unassigned" : undefined,
  };
  const href = (patch: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...keep, ...patch })) if (v) p.set(k, v);
    const qs = p.toString();
    return `/console/banks/${id}${qs ? `?${qs}` : ""}`;
  };
  const back = new URLSearchParams(Object.entries({ ...keep, page: page > 1 ? String(page) : undefined }).filter(([, v]) => v) as [string, string][]).toString();
  const kpis = [
    { label: "Active (approved)", value: st.APPROVED ?? 0, hint: `Easy ${df.EASY ?? 0} · Medium ${df.MEDIUM ?? 0} · Hard ${df.HARD ?? 0}`, tone: "text-emerald-700" },
    { label: "Drafts to review", value: st.DRAFT ?? 0, hint: "Activate them to use in tests", tone: "text-amber-700" },
    { label: "Rejected", value: st.REJECTED ?? 0, hint: "Kept for reference", tone: "text-red-700" },
    { label: "Inactive", value: st.ARCHIVED ?? 0, hint: "Hidden from new tests", tone: "text-slate-700" },
    { label: "Test papers", value: assessments.length, hint: "Using this bank", tone: "text-slate-900" },
  ];
  const iconBtn = "grid h-8 w-8 place-items-center rounded-md transition-colors";

  return (
    <>
      <PageHeader
        title={role.name}
        breadcrumb={<Link href="/console/banks">Role banks</Link>}
        description={role.description ?? "Questions in this bank can only be used in test papers for this role."}
        actions={
          <>
            <LinkButton href={`/console/questions/new?role=${id}`} variant="outline">
              <PenLine className="h-4 w-4" /> Write question
            </LinkButton>
            <LinkButton href={`/console/assessments/new?role=${id}`}>
              <Plus className="h-4 w-4" /> New test paper
            </LinkButton>
          </>
        }
      />

      {sp.notice && (
        <div className="mb-6">
          <FormAlert tone={/could not|cannot|select at least/i.test(sp.notice) ? "error" : "success"}>{sp.notice}</FormAlert>
        </div>
      )}

      {/* Key numbers: one bordered strip */}
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 shadow-card sm:grid-cols-3 xl:grid-cols-5">
        {kpis.map((k) => (
          <div key={k.label} className="bg-white px-5 py-4">
            <dt className="text-xs font-medium text-slate-500">{k.label}</dt>
            <dd className={`mt-1 text-2xl font-semibold tabular-nums ${k.tone}`}>{k.value.toLocaleString("en-IN")}</dd>
            <p className="mt-0.5 text-xs text-slate-500">{k.hint}</p>
          </div>
        ))}
      </dl>

      {/* AI generation lives here (one place for the whole console). New questions land in the table below as drafts. */}
      <details className="group mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card" open={bankTotal === 0}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="flex items-center gap-2 font-semibold text-slate-900">
              <Sparkles className="h-4 w-4 text-brand-700" aria-hidden /> Generate questions with AI
            </span>
            <span className="mt-0.5 block text-sm text-slate-500">From a topic or a PDF / Word document. New questions appear in the table below as drafts.</span>
          </span>
          <span className="shrink-0 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 group-open:hidden">Open</span>
          <span className="hidden shrink-0 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 group-open:inline">Close</span>
        </summary>
        <div className="border-t border-slate-200 bg-slate-50/50 p-4 sm:p-5">
          <AiQuestionPanel title="Generation settings" roleName={role.name} jobRoleId={id} subjectDefault={role.name} defaultTemperature={settings.aiGenTemperature} />
        </div>
      </details>

      {/* Questions */}
      <Card className="mt-6">
        <CardHeader
          title={unassignedTab ? "Unassigned questions (no role)" : "Questions in this bank"}
          description={
            unassignedTab
              ? "Older questions without a job role. Select them and move them into this bank."
              : "AI-generated and hand-written questions. Only Active questions are used in test papers."
          }
          actions={
            unassignedCount > 0 ? (
              <Link
                href={unassignedTab ? `/console/banks/${id}` : `/console/banks/${id}?tab=unassigned`}
                className="rounded-md px-3 py-1.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50"
              >
                {unassignedTab ? "Back to this bank" : `Assign unassigned (${unassignedCount})`}
              </Link>
            ) : undefined
          }
        />

        {!unassignedTab && (
          <nav aria-label="Question status" className="flex gap-1 overflow-x-auto border-b border-slate-200 px-4">
            {TABS.map((t) => (
              <Link
                key={t.value}
                href={href({ view: t.value === "active" ? undefined : t.value, page: undefined })}
                aria-current={view.value === t.value ? "page" : undefined}
                className={`-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
                  view.value === t.value ? "border-brand-600 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                {t.label}
                <span className="rounded-full bg-slate-100 px-1.5 text-xs tabular-nums text-slate-600">{tabCount(t).toLocaleString("en-IN")}</span>
              </Link>
            ))}
          </nav>
        )}

        <form method="get" className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-6">
          {unassignedTab && <input type="hidden" name="tab" value="unassigned" />}
          {view.value !== "active" && !unassignedTab && <input type="hidden" name="view" value={view.value} />}
          <Input name="q" placeholder="Search question, topic or subject" defaultValue={q} className="lg:col-span-2" aria-label="Search questions" />
          <Select name="difficulty" defaultValue={sp.difficulty ?? ""} aria-label="Difficulty">
            <option value="">Any difficulty</option>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </Select>
          <Select name="type" defaultValue={sp.type ?? ""} aria-label="Question type">
            <option value="">Any type</option>
            <option value="SINGLE_CHOICE">Single choice</option>
            <option value="MULTIPLE_CHOICE">Multiple choice</option>
            <option value="TRUE_FALSE">True / False</option>
            <option value="SUBJECTIVE">Written answer</option>
          </Select>
          <Select name="source" defaultValue={sp.source ?? ""} aria-label="Source">
            <option value="">AI and manual</option>
            <option value="AI">AI generated</option>
            <option value="MANUAL">Written by staff</option>
          </Select>
          <div className="flex gap-2">
            <Select name="size" defaultValue={String(size)} aria-label="Rows per page" className="min-w-[7.5rem]">
              {SIZES.map((n) => (
                <option key={n} value={n}>{n} / page</option>
              ))}
            </Select>
            <Button type="submit" variant="secondary">Apply</Button>
          </div>
        </form>

        {rows.length === 0 ? (
          <EmptyState
            title={q || sp.type || sp.difficulty || sp.source ? "No question matches these filters" : unassignedTab ? "No unassigned questions" : `No ${view.label.toLowerCase()} questions`}
            description={q || sp.type || sp.difficulty || sp.source ? "Change or clear the filters." : "Generate questions with AI above, or write one."}
          />
        ) : (
          <form action={unassignedTab ? assignToRole.bind(null, id) : bankBulkAction.bind(null, id)}>
            <input type="hidden" name="back" value={back} />
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-sm">
              <span className="text-slate-600">With selected:</span>
              {unassignedTab ? (
                <Button type="submit" size="sm">Move into {role.name}</Button>
              ) : (
                <>
                  <Button type="submit" name="status" value="APPROVED" size="sm" variant="success">Activate</Button>
                  <Button type="submit" name="status" value="ARCHIVED" size="sm" variant="outline">Make inactive</Button>
                  <Button type="submit" name="status" value="REJECTED" size="sm" variant="ghost">Reject</Button>
                  <ConfirmButton
                    name="status"
                    value="DELETE"
                    message="Delete the selected questions? Questions already used in a test are made inactive instead, so old results stay correct."
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </ConfirmButton>
                </>
              )}
            </div>
            <Table className="min-w-[980px]">
              <THead>
                <tr>
                  <TH className="w-10 text-center"><SelectAll /></TH>
                  <TH className="w-14 text-center">S.No</TH>
                  <TH>Question</TH>
                  <TH className="w-32">Type</TH>
                  <TH className="w-28">Difficulty</TH>
                  <TH className="w-16 text-right">Marks</TH>
                  <TH className="w-28">Status</TH>
                  <TH className="w-40">Updated</TH>
                  {!unassignedTab && <TH className="w-24 text-right">Actions</TH>}
                </tr>
              </THead>
              <TBody>
                {rows.map((qn, i) => (
                  <TR key={qn.id}>
                    <TD className="text-center">
                      <input type="checkbox" name="ids" value={qn.id} aria-label="Select question" className="h-4 w-4 accent-brand-600" />
                    </TD>
                    <TD className="text-center tabular-nums text-slate-500">{(page - 1) * size + i + 1}</TD>
                    <TD>
                      <Link href={`/console/questions/${qn.id}`} className="line-clamp-2 font-medium text-slate-900 hover:text-brand-700">
                        {stripMarkdown(qn.stem)}
                      </Link>
                      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        {qn.subject && <span>{qn.subject}</span>}
                        {qn.subject && qn.topic && <span aria-hidden>/</span>}
                        {qn.topic && <span>{qn.topic}</span>}
                        {qn.source === "AI" ? <Badge tone="violet">AI</Badge> : qn.source === "IMPORT" ? <Badge tone="slate">Imported</Badge> : <Badge tone="slate">Manual</Badge>}
                        {qn.flags.length > 0 && <Badge tone="amber">{qn.flags.map(titleCase).join(", ")}</Badge>}
                      </p>
                    </TD>
                    <TD className="whitespace-nowrap text-xs">{titleCase(qn.type)}</TD>
                    <TD><Badge tone={qn.difficulty === "EASY" ? "green" : qn.difficulty === "HARD" ? "red" : "amber"}>{titleCase(qn.difficulty)}</Badge></TD>
                    <TD className="text-right tabular-nums">{qn.marks}</TD>
                    <TD>{qn.status === "ARCHIVED" ? <Badge tone="slate">Inactive</Badge> : qn.status === "APPROVED" ? <Badge tone="green">Active</Badge> : <StatusBadge status={qn.status} />}</TD>
                    <TD className="whitespace-nowrap text-xs">{formatDateTime(qn.updatedAt)}</TD>
                    {!unassignedTab && (
                      <TD className="text-right">
                        <span className="inline-flex gap-0.5">
                          {qn.status === "APPROVED" ? (
                            <button
                              formAction={bankRowAction.bind(null, id, qn.id, "ARCHIVED")}
                              className={`${iconBtn} text-emerald-600 hover:bg-amber-50 hover:text-amber-700`}
                              title="Active — click to make inactive"
                              aria-label="Make inactive"
                            >
                              <Power className="h-4 w-4" />
                            </button>
                          ) : (
                            <button
                              formAction={bankRowAction.bind(null, id, qn.id, "APPROVED")}
                              className={`${iconBtn} text-slate-400 hover:bg-emerald-50 hover:text-emerald-700`}
                              title={qn.status === "DRAFT" ? "Draft — click to approve and activate" : "Inactive — click to activate"}
                              aria-label="Activate"
                            >
                              <Power className="h-4 w-4" />
                            </button>
                          )}
                          <ConfirmButton
                            formAction={bankRowAction.bind(null, id, qn.id, "DELETE")}
                            message="Delete this question? If it was already used in a test it is made inactive instead."
                            className={`${iconBtn} text-slate-400 hover:bg-red-50 hover:text-red-600`}
                          >
                            <Trash2 className="h-4 w-4" aria-label="Delete question" />
                          </ConfirmButton>
                        </span>
                      </TD>
                    )}
                  </TR>
                ))}
              </TBody>
            </Table>
          </form>
        )}
        <Pagination page={page} pageSize={size} total={total} params={keep} />
      </Card>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader
            title="Test papers using this bank"
            actions={
              <LinkButton href={`/console/assessments/new?role=${id}`} size="sm">
                <Plus className="h-4 w-4" /> New test paper
              </LinkButton>
            }
          />
          {assessments.length === 0 ? (
            <EmptyState title="No test papers yet" description="Create one — it can use only this role's questions." />
          ) : (
            <Table className="min-w-[560px]">
              <THead>
                <tr>
                  <TH>Test paper</TH>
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
            {bankTotal === 0 && assessments.length === 0 && (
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
