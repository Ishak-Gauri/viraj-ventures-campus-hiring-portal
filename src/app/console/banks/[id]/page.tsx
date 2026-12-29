import Link from "next/link";
import { notFound } from "next/navigation";
import type { Difficulty, Prisma, QuestionSource, QuestionStatus, QuestionType } from "@prisma/client";
import { PenLine, Plus, Power, Sparkles, Trash2, X } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button, LinkButton } from "@/components/ui/button";
import { FormAlert, Input, Select } from "@/components/ui/form";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination, pageOf } from "@/components/pagination";
import { SelectAll } from "@/components/select-all";
import { ConfirmButton } from "@/components/confirm-button";
import { stripMarkdown } from "@/components/rich-text";
import { formatDateTime, titleCase } from "@/lib/utils";
import { getSettings } from "@/lib/settings";
import { AiQuestionPanel } from "../../assessments/[id]/section-ai-fill";
import { RoleSettingsButton } from "../role-forms";
import { assignToRole, bankBulkAction, bankRowAction, deleteRole, updateRole } from "../actions";
import { AutoSubmit } from "@/components/auto-submit";

export const metadata = { title: "Role bank" };
const PAGE_SIZE = 10;
const TABS = [
  { value: "active", label: "Active", status: "APPROVED" },
  { value: "draft", label: "Drafts", status: "DRAFT" },
  { value: "rejected", label: "Rejected", status: "REJECTED" },
  { value: "inactive", label: "Inactive", status: "ARCHIVED" },
  { value: "all", label: "All", status: null },
] as const;

type SP = { q?: string; view?: string; type?: string; difficulty?: string; source?: string; section?: string; page?: string; tab?: string; notice?: string };

export default async function RoleBankPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  await requireStaff("banks.manage");
  const { id } = await params;
  const sp = await searchParams;
  const role = await prisma.jobRole.findUnique({ where: { id } });
  if (!role) notFound();
  const page = pageOf(sp.page);
  const size = PAGE_SIZE;
  const unassignedTab = sp.tab === "unassigned";
  const view = TABS.find((t) => t.value === sp.view) ?? TABS[0];
  const q = (sp.q ?? "").trim().slice(0, 200);
  const section = (sp.section ?? "").trim().slice(0, 120);

  // Section filter: "General" also matches questions saved without a section.
  const sectionWhere: Prisma.QuestionWhereInput | null = section
    ? section === "General"
      ? { OR: [{ subject: null }, { subject: "" }, { subject: { equals: "General", mode: "insensitive" } }] }
      : { subject: { equals: section, mode: "insensitive" } }
    : null;
  const filters: Prisma.QuestionWhereInput = {
    ...((q || sectionWhere)
      ? {
          AND: [
            ...(q ? [{ OR: [{ stem: { contains: q, mode: "insensitive" as const } }, { topic: { contains: q, mode: "insensitive" as const } }, { subject: { contains: q, mode: "insensitive" as const } }] }] : []),
            ...(sectionWhere ? [sectionWhere] : []),
          ],
        }
      : {}),
    ...(sp.type && ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SUBJECTIVE"].includes(sp.type) ? { type: sp.type as QuestionType } : {}),
    ...(sp.difficulty && ["EASY", "MEDIUM", "HARD"].includes(sp.difficulty) ? { difficulty: sp.difficulty as Difficulty } : {}),
    ...(sp.source === "AI" || sp.source === "MANUAL" ? { source: sp.source as QuestionSource } : {}),
  };
  const where: Prisma.QuestionWhereInput = unassignedTab
    ? { jobRoleId: null, status: { not: "ARCHIVED" }, ...filters }
    : { jobRoleId: id, ...(view.status ? { status: view.status as QuestionStatus } : {}), ...filters };

  const [rows, total, byStatus, byDiff, paperCount, unassignedCount, settings, bySection] = await Promise.all([
    prisma.question.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * size, take: size }),
    prisma.question.count({ where }),
    prisma.question.groupBy({ by: ["status"], where: { jobRoleId: id, ...filters }, _count: { _all: true } }),
    prisma.question.groupBy({ by: ["difficulty"], where: { jobRoleId: id, status: "APPROVED" }, _count: { _all: true } }),
    prisma.assessment.count({ where: { jobRoleId: id } }),
    prisma.question.count({ where: { jobRoleId: null, status: { not: "ARCHIVED" } } }),
    getSettings(),
    // Sections used in this bank (for the filter), with question counts
    prisma.question.groupBy({ by: ["subject"], where: { jobRoleId: id }, _count: { _all: true }, orderBy: { subject: "asc" }, take: 300 }),
  ]);
  const sections = (() => {
    const m = new Map<string, number>();
    for (const r of bySection) {
      const name = r.subject?.trim() || "General";
      const key = [...m.keys()].find((k) => k.toLowerCase() === name.toLowerCase()) ?? name;
      m.set(key, (m.get(key) ?? 0) + r._count._all);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], "en", { sensitivity: "base" }));
  })();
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
    section: section || undefined,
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
    { label: "Test papers", value: paperCount, hint: "Using this bank", tone: "text-slate-900", href: `/console/assessments?role=${id}` },
  ];
  const iconBtn = "grid h-8 w-8 place-items-center rounded-md transition-colors";

  return (
    <>
      <PageHeader
        title={role.name}
        breadcrumb={<Link href="/console/banks">Role banks</Link>}
        description="Questions in this bank can only be used in test papers for this role."
        actions={
          <>
            <RoleSettingsButton
              action={updateRole.bind(null, id)}
              deleteAction={deleteRole.bind(null, id)}
              values={{ name: role.name, active: role.active }}
              canDelete={bankTotal === 0 && paperCount === 0}
            />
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
            {"href" in k && k.href && k.value > 0 ? (
              <Link href={k.href} className="mt-0.5 inline-block text-xs font-medium text-brand-700 hover:underline">View test papers</Link>
            ) : (
              <p className="mt-0.5 text-xs text-slate-500">{k.hint}</p>
            )}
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
          <AiQuestionPanel title="Generation settings" roleName={role.name} jobRoleId={id} subjectDefault="" defaultTemperature={settings.aiGenTemperature} />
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

        <form method="get" className="grid grid-cols-2 gap-3 border-b border-slate-200 p-4 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_auto]" key={JSON.stringify(sp)}>
          <AutoSubmit />
          {unassignedTab && <input type="hidden" name="tab" value="unassigned" />}
          {view.value !== "active" && !unassignedTab && <input type="hidden" name="view" value={view.value} />}
          <Input name="q" placeholder="Search question or section" defaultValue={q} className="col-span-2 md:col-span-4 lg:col-span-6 xl:col-span-1" aria-label="Search questions" />
          <Select name="section" defaultValue={sections.some(([n]) => n.toLowerCase() === section.toLowerCase()) ? sections.find(([n]) => n.toLowerCase() === section.toLowerCase())![0] : ""} aria-label="Section">
            <option value="">All sections</option>
            {sections.map(([n, c]) => (
              <option key={n} value={n}>{n} ({c})</option>
            ))}
          </Select>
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
          <Button type="submit" variant="secondary" className="col-span-2 md:col-span-1">Apply</Button>
        </form>
        {(q || section || sp.difficulty || sp.type || sp.source) && (
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-[#fbf6ea] px-4 py-2 text-xs">
            <span className="text-slate-600">Showing only:</span>
            {(
              [
                ["q", q ? `“${q}”` : ""],
                ["section", section ? `Section: ${section}` : ""],
                ["difficulty", sp.difficulty ? `Difficulty: ${sp.difficulty.charAt(0)}${sp.difficulty.slice(1).toLowerCase()}` : ""],
                ["type", sp.type ? `Type: ${sp.type.replace(/_/g, " ").toLowerCase()}` : ""],
                ["source", sp.source ? (sp.source === "AI" ? "AI generated" : "Written by staff") : ""],
              ] as const
            )
              .filter(([, label]) => label)
              .map(([k, label]) => (
                <Link key={k} href={href({ [k]: undefined, page: undefined })} className="inline-flex items-center gap-1 rounded-full border border-[#e6d9bf] bg-white px-2.5 py-0.5 font-medium capitalize text-slate-700 hover:border-slate-400">
                  {label} <X className="h-3 w-3" aria-hidden />
                </Link>
              ))}
            <Link href={href({ q: undefined, section: undefined, difficulty: undefined, type: undefined, source: undefined, page: undefined })} className="font-medium text-slate-600 hover:text-slate-900">
              Clear all
            </Link>
          </div>
        )}

        {rows.length === 0 ? (
          <EmptyState
            title={q || section || sp.type || sp.difficulty || sp.source ? "No question matches these filters" : unassignedTab ? "No unassigned questions" : `No ${view.label.toLowerCase()} questions`}
            description={q || section || sp.type || sp.difficulty || sp.source ? "Change or clear the filters." : "Generate questions with AI above, or write one."}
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
                  <TH className="w-40">Created</TH>
                  {!unassignedTab && <TH className="w-32 text-right">Actions</TH>}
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
                        <Link href={href({ section: qn.subject?.trim() || "General", page: undefined })} className="font-medium text-slate-600 hover:text-brand-700" title="Show only this section">
                          {qn.subject?.trim() || "General"}
                        </Link>
                        {qn.topic && qn.topic.trim().toLowerCase() !== (qn.subject?.trim() || "General").toLowerCase() && (
                          <>
                            <span aria-hidden>/</span>
                            <span>{qn.topic}</span>
                          </>
                        )}
                        {qn.source === "AI" ? <Badge tone="violet">AI</Badge> : qn.source === "IMPORT" ? <Badge tone="slate">Imported</Badge> : <Badge tone="slate">Manual</Badge>}
                        {qn.flags.length > 0 && <Badge tone="amber">{qn.flags.map(titleCase).join(", ")}</Badge>}
                      </p>
                    </TD>
                    <TD className="whitespace-nowrap text-xs">{titleCase(qn.type)}</TD>
                    <TD><Badge tone={qn.difficulty === "EASY" ? "green" : qn.difficulty === "HARD" ? "red" : "amber"}>{titleCase(qn.difficulty)}</Badge></TD>
                    <TD className="text-right tabular-nums">{qn.marks}</TD>
                    <TD>{qn.status === "ARCHIVED" ? <Badge tone="slate">Inactive</Badge> : qn.status === "APPROVED" ? <Badge tone="green">Active</Badge> : <StatusBadge status={qn.status} />}</TD>
                    <TD className="whitespace-nowrap text-xs">{formatDateTime(qn.createdAt)}</TD>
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
                          <Link
                            href={`/console/questions/${qn.id}`}
                            className={`${iconBtn} text-slate-400 hover:bg-slate-100 hover:text-slate-900`}
                            title="Open and edit"
                            aria-label="Edit question"
                          >
                            <PenLine className="h-4 w-4" />
                          </Link>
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
        <Pagination page={page} pageSize={size} total={total} params={keep} alwaysShowControls />
      </Card>

    </>
  );
}
