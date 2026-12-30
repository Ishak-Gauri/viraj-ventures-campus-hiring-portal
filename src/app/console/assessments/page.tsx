import Link from "next/link";
import { Archive, CopyPlus, Eye, PenLine, Plus, Power, Trash2, X } from "lucide-react";
import type { AssessmentStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination, pageOf } from "@/components/pagination";
import { SearchBar } from "@/components/search-bar";
import { ConfirmButton } from "@/components/confirm-button";
import { formatDateTime } from "@/lib/utils";
import { deleteAssessment, newVersion, setAssessmentStatus } from "./actions";
import { addPaperToDrive } from "../drives/actions";
import { AddToDriveButton } from "./add-to-drive";

export const metadata = { title: "Test papers" };
const PAGE_SIZE = 10;
const TABS: { value: string; label: string; statuses: AssessmentStatus[] | null }[] = [
  { value: "all", label: "All", statuses: null },
  { value: "draft", label: "Draft", statuses: ["DRAFT", "REVIEW"] },
  { value: "published", label: "Published", statuses: ["PUBLISHED", "ACTIVE"] },
  { value: "closed", label: "Closed", statuses: ["CLOSED"] },
  { value: "archived", label: "Archived", statuses: ["ARCHIVED"] },
];

export default async function AssessmentsPage({ searchParams }: { searchParams: Promise<{ page?: string; q?: string; status?: string; role?: string }> }) {
  await requireStaff("assessments.manage");
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const q = (sp.q ?? "").trim().slice(0, 120);
  const tab = TABS.find((t) => t.value === sp.status) ?? TABS[0];
  const roleId = (sp.role ?? "").slice(0, 40) || undefined;
  const roleFilter = roleId ? await prisma.jobRole.findUnique({ where: { id: roleId }, select: { id: true, name: true } }) : null;
  const search: Prisma.AssessmentWhereInput = {
    ...(q ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { jobRole: { is: { name: { contains: q, mode: "insensitive" } } } }] } : {}),
    ...(roleFilter ? { jobRoleId: roleFilter.id } : {}),
  };
  const where: Prisma.AssessmentWhereInput = { ...search, ...(tab.statuses ? { status: { in: tab.statuses } } : {}) };
  const [total, rows, byStatus] = await Promise.all([
    prisma.assessment.count({ where }),
    prisma.assessment.findMany({
      where,
      // Latest first
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        jobRole: { select: { id: true, name: true } },
        roles: { select: { drive: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" }, take: 2 },
        drives: { select: { id: true, name: true }, take: 2 },
        _count: { select: { sections: true, attempts: true, drives: true, roles: true } },
      },
    }),
    prisma.assessment.groupBy({ by: ["status"], where: search, _count: { _all: true } }),
  ]);
  const count = (t: (typeof TABS)[number]) =>
    byStatus.filter((b) => !t.statuses || t.statuses.includes(b.status)).reduce((n, b) => n + b._count._all, 0);
  const tabHref = (v: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (roleFilter) p.set("role", roleFilter.id);
    if (v !== "all") p.set("status", v);
    const qs = p.toString();
    return `/console/assessments${qs ? `?${qs}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Test papers"
        description="Build a paper from a role question bank (add questions by hand or fill sections with AI), publish it, then add it to a drive."
        actions={
          <LinkButton href="/console/assessments/new">
            <Plus className="h-4 w-4" /> New test paper
          </LinkButton>
        }
      />
      <Card className="overflow-visible">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="w-full max-w-md">
            <SearchBar placeholder="Search test paper or job role" value={q} keep={{ status: tab.value === "all" ? undefined : tab.value, role: roleFilter?.id }} />
            {roleFilter && (
              <Link
                href={`/console/assessments${tab.value !== "all" ? `?status=${tab.value}` : ""}`}
                className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-800 hover:bg-brand-100"
                title="Show papers from all banks"
              >
                Bank: {roleFilter.name} <X className="h-3.5 w-3.5" aria-hidden />
              </Link>
            )}
          </div>
          <nav aria-label="Filter by status" className="inline-flex w-fit flex-wrap rounded-lg bg-slate-100 p-1 text-sm">
            {TABS.map((t) => (
              <Link
                key={t.value}
                href={tabHref(t.value)}
                aria-current={tab.value === t.value ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
                  tab.value === t.value ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.label}
                <span className="rounded-full bg-slate-200/70 px-1.5 text-xs tabular-nums text-slate-600">{count(t).toLocaleString("en-IN")}</span>
              </Link>
            ))}
          </nav>
        </div>
        {rows.length === 0 ? (
          <EmptyState
            title={q || roleFilter || tab.value !== "all" ? "No test paper matches" : "No test papers yet"}
            description={q || roleFilter || tab.value !== "all" ? "Clear the search or pick another status." : "Create one from a role question bank."}
            action={<LinkButton href="/console/assessments/new">New test paper</LinkButton>}
          />
        ) : (
          <Table className="min-w-[1080px] table-fixed">
            <colgroup>
              <col className="w-16" />
              <col />
              <col className="w-28" />
              <col className="w-32" />
              <col className="w-48" />
              <col className="w-80" />
            </colgroup>
            <THead>
              <tr>
                <TH className="text-center">S.No</TH>
                <TH>Test paper</TH>
                <TH>Status</TH>
                <TH>Size</TH>
                <TH>Used in drives</TH>
                <TH className="text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((a, i) => {
                const editable = a.status === "DRAFT" || a.status === "REVIEW";
                const deletable = !a._count.attempts && !a._count.drives && !a._count.roles;
                const live = a.status === "PUBLISHED" || a.status === "ACTIVE";
                const perCandidate = (a.publishedSnapshot as { totalQuestions?: number } | null)?.totalQuestions;
                const usedIn = [...a.drives, ...a.roles.map((r) => r.drive)].filter((d, k, all) => all.findIndex((x) => x.id === d.id) === k);
                const usedCount = a._count.drives + a._count.roles;
                return (
                  <TR key={a.id}>
                    <TD className="text-center tabular-nums text-slate-500">{(page - 1) * PAGE_SIZE + i + 1}</TD>
                    <TD>
                      <Link href={`/console/assessments/${a.slug ?? a.id}`} className="font-semibold text-slate-900 hover:text-brand-700">{a.title}</Link>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span>Version {a.version}</span>
                        <span aria-hidden>·</span>
                        {a.jobRole ? (
                          <Link href={`/console/banks/${a.jobRole.id}`} className="font-medium text-brand-800 hover:underline">{a.jobRole.name} bank</Link>
                        ) : (
                          <span className="font-medium text-red-600">No job role</span>
                        )}
                        <span aria-hidden>·</span>
                        <span title="Created">{formatDateTime(a.createdAt)}</span>
                      </p>
                    </TD>
                    <TD><StatusBadge status={a.status} /></TD>
                    <TD className="text-sm">
                      <span className="tabular-nums text-slate-900">{a.durationMinutes} min</span>
                      <p className="text-xs text-slate-500">
                        {perCandidate ? `${perCandidate} questions` : `${a._count.sections} section${a._count.sections === 1 ? "" : "s"}`}
                        {a._count.attempts ? ` · ${a._count.attempts} taken` : ""}
                      </p>
                    </TD>
                    <TD className="text-sm">
                      {usedCount === 0 ? (
                        <span className="text-slate-400">Not in any drive</span>
                      ) : (
                        <>
                          {usedIn.map((d) => (
                            <Link key={d.id} href={`/console/drives/${d.id}`} className="block truncate text-slate-700 hover:text-brand-700" title={d.name}>
                              {d.name}
                            </Link>
                          ))}
                          {usedCount > usedIn.length && <span className="text-xs text-slate-500">+{usedCount - usedIn.length} more</span>}
                        </>
                      )}
                    </TD>
                    <TD className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <AddToDriveButton action={addPaperToDrive.bind(null, a.id)} assessmentId={a.id} paperTitle={a.title} canAdd={live} />
                        <PaperIcons
                          id={a.id}
                          slug={a.slug ?? a.id}
                          title={a.title}
                          status={a.status}
                          editable={editable}
                          deletable={deletable}
                        />
                      </div>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ q: q || undefined, status: tab.value === "all" ? undefined : tab.value, role: roleFilter?.id }} alwaysShowControls />
      </Card>
    </>
  );
}

const ICON = "grid h-8 w-8 place-items-center rounded-md text-slate-500 transition-colors";

/** Row actions as icon buttons with tooltips (no dropdown, so nothing gets clipped inside the scrolling table). */
function PaperIcons({
  id,
  slug,
  title,
  status,
  editable,
  deletable,
}: {
  id: string;
  /** Readable address part (falls back to the id). */
  slug: string;
  title: string;
  status: AssessmentStatus;
  editable: boolean;
  deletable: boolean;
}) {
  const live = status === "PUBLISHED" || status === "ACTIVE";
  return (
    <>
      {editable ? (
        <Link href={`/console/assessments/${slug}`} className={`${ICON} hover:bg-emerald-50 hover:text-emerald-700`} title="Draft — open to check and publish" aria-label={`Publish ${title}`}>
          <Power className="h-4 w-4" />
        </Link>
      ) : live ? (
        <form action={setAssessmentStatus.bind(null, id, "CLOSED")}>
          <button className={`${ICON} text-emerald-600 hover:bg-amber-50 hover:text-amber-700`} title="Published — click to close (no new students)" aria-label={`Close ${title}`}>
            <Power className="h-4 w-4" />
          </button>
        </form>
      ) : (
        <form action={setAssessmentStatus.bind(null, id, status === "ARCHIVED" ? "CLOSED" : "PUBLISHED")}>
          <button
            className={`${ICON} hover:bg-emerald-50 hover:text-emerald-700`}
            title={status === "ARCHIVED" ? "Archived — click to restore (closed)" : "Closed — click to re-open"}
            aria-label={`Re-open ${title}`}
          >
            <Power className="h-4 w-4" />
          </button>
        </form>
      )}
      <Link href={`/console/assessments/${slug}${editable ? "" : "/edit"}`} className={`${ICON} hover:bg-slate-100 hover:text-slate-900`} title={editable ? "Edit sections and questions" : "Edit details"} aria-label={`Edit ${title}`}>
        <PenLine className="h-4 w-4" />
      </Link>
      <Link href={`/console/assessments/${slug}/preview`} className={`${ICON} hover:bg-slate-100 hover:text-slate-900`} title="Preview as a student" aria-label={`Preview ${title}`}>
        <Eye className="h-4 w-4" />
      </Link>
      <form action={newVersion.bind(null, id)}>
        <button className={`${ICON} hover:bg-slate-100 hover:text-slate-900`} title="Duplicate as a new version" aria-label={`Duplicate ${title}`}>
          <CopyPlus className="h-4 w-4" />
        </button>
      </form>
      {deletable ? (
        <form action={deleteAssessment.bind(null, id)}>
          <ConfirmButton message={`Delete "${title}"? Sections are removed; questions stay in their role bank.`} className={`${ICON} hover:bg-red-50 hover:text-red-600`}>
            <Trash2 className="h-4 w-4" aria-label={`Delete ${title}`} />
          </ConfirmButton>
        </form>
      ) : status !== "ARCHIVED" && status !== "ACTIVE" ? (
        <form action={setAssessmentStatus.bind(null, id, "ARCHIVED")}>
          <ConfirmButton message={`"${title}" is in use, so it can't be deleted. Archive it instead? It stays in old results.`} className={`${ICON} hover:bg-amber-50 hover:text-amber-700`}>
            <Archive className="h-4 w-4" aria-label={`Archive ${title}`} />
          </ConfirmButton>
        </form>
      ) : (
        <span className={`${ICON} cursor-not-allowed text-slate-300`} title="In use — can't be deleted">
          <Trash2 className="h-4 w-4" aria-hidden />
        </span>
      )}
    </>
  );
}
