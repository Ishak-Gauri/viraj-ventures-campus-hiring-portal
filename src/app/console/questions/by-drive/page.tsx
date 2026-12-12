import Link from "next/link";
import type { DriveStatus, Prisma } from "@prisma/client";
import { ChevronRight, Clock, PenLine, Power, Trash2, X } from "lucide-react";
import { can } from "@/lib/permissions";
import { ConfirmButton } from "@/components/confirm-button";
import { driveDelete, driveRemoveRole, driveSetStatus } from "./actions";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { SearchBar } from "@/components/search-bar";
import { Pagination, pageOf } from "@/components/pagination";
import { cn } from "@/lib/utils";
import { stripMarkdown } from "@/components/rich-text";

export const metadata = { title: "Questions by drive" };
export const dynamic = "force-dynamic";
const PAGE_SIZE = 10;
const PREVIEW = 5;
const TABS: { value: string; label: string; status: DriveStatus | null }[] = [
  { value: "all", label: "All", status: null },
  { value: "open", label: "Open", status: "OPEN" },
  { value: "draft", label: "Draft", status: "DRAFT" },
  { value: "closed", label: "Closed", status: "CLOSED" },
];
const th = "border-r border-slate-200 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 last:border-r-0";
const td = "border-r border-slate-200 px-4 py-3 align-top last:border-r-0";
const icon = "grid h-8 w-8 place-items-center rounded-md text-slate-500 transition-colors";

const testSelect = {
  id: true,
  title: true,
  status: true,
  version: true,
  durationMinutes: true,
  sections: {
    orderBy: { order: "asc" as const },
    select: {
      id: true,
      title: true,
      questionCount: true,
      _count: { select: { pool: true } },
      // A short preview per section; the full list is on the role page
      pool: { orderBy: { addedAt: "asc" as const }, take: PREVIEW, select: { question: { select: { id: true, stem: true, difficulty: true, type: true } } } },
    },
  },
};

/** Which questions each drive's job roles use: Drive → Job role → Test paper → Questions. One row per drive. */
export default async function QuestionsByDrive({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; status?: string }> }) {
  const user = await requireStaff("questions.manage");
  const canDrives = can(user.role, "drives.manage");
  const canDeleteAll = can(user.role, "candidates.delete");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = pageOf(sp.page);
  const tab = TABS.find((t) => t.value === sp.status) ?? TABS[0];
  const search: Prisma.DriveWhereInput = {
    status: { not: "ARCHIVED" },
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { code: { contains: q.toLowerCase() } }] } : {}),
  };
  const where: Prisma.DriveWhereInput = tab.status ? { ...search, status: tab.status } : search;

  const [drives, total, byStatus] = await Promise.all([
    prisma.drive.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        code: true,
        status: true,
        _count: { select: { candidates: true } },
        assessment: { select: testSelect },
        roles: { orderBy: { order: "asc" }, select: { id: true, title: true, _count: { select: { candidates: true } }, assessment: { select: testSelect } } },
      },
    }),
    prisma.drive.count({ where }),
    prisma.drive.groupBy({ by: ["status"], where: search, _count: { _all: true } }),
  ]);
  const count = (t: (typeof TABS)[number]) => byStatus.filter((b) => !t.status || b.status === t.status).reduce((n, b) => n + b._count._all, 0);
  const tabHref = (v: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (v !== "all") p.set("status", v);
    const s = p.toString();
    return `/console/questions/by-drive${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Questions by drive"
        description="See which test paper and questions each drive’s job roles use. Open a role to see its questions section by section."
      />

      <Card className="overflow-visible">
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="w-full max-w-md">
            <SearchBar placeholder="Search drive name or link" value={q} keep={{ status: tab.value === "all" ? undefined : tab.value }} />
          </div>
          <nav aria-label="Filter by status" className="inline-flex w-fit flex-wrap rounded-lg bg-slate-100 p-1 text-sm">
            {TABS.map((t) => (
              <Link
                key={t.value}
                href={tabHref(t.value)}
                aria-current={tab.value === t.value ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors",
                  tab.value === t.value ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200" : "text-slate-600 hover:text-slate-900",
                )}
              >
                {t.label}
                <span className="rounded-full bg-slate-200/70 px-1.5 text-xs tabular-nums text-slate-600">{count(t).toLocaleString("en-IN")}</span>
              </Link>
            ))}
          </nav>
        </div>

        {drives.length === 0 ? (
          <EmptyState
            title={q || tab.status ? "No drive matches" : "No drives yet"}
            description={q || tab.status ? "Clear the search or pick another status." : "Create a recruitment drive and add job roles to it."}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1040px] table-fixed border-collapse text-sm">
              <colgroup>
                <col className="w-16" />
                <col className="w-[24%]" />
                <col className="w-28" />
                <col />
                <col className="w-28" />
                <col className="w-36" />
              </colgroup>
              <thead className="border-b border-slate-200 bg-[#f8f1e3]">
                <tr>
                  <th className={cn(th, "text-center")}>S.No</th>
                  <th className={th}>Drive</th>
                  <th className={th}>Status</th>
                  <th className={th}>Job roles and test papers</th>
                  <th className={cn(th, "text-right")}>Students</th>
                  <th className={cn(th, "text-right")}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {drives.map((d, i) => {
                  const roles =
                    d.roles.length > 0
                      ? d.roles.map((r) => ({ key: r.id, roleId: r.id as string | null, candidates: r._count.candidates, title: r.title, test: r.assessment }))
                      : d.assessment
                        ? [{ key: "common", roleId: null as string | null, candidates: d._count.candidates, title: "All students (common test)", test: d.assessment }]
                        : [];
                  const canDelete = canDrives && (d._count.candidates === 0 || canDeleteAll);
                  return (
                    <tr key={d.id} className="border-b border-slate-200 last:border-b-0 hover:bg-slate-50/60">
                      <td className={cn(td, "text-center tabular-nums text-slate-500")}>{(page - 1) * PAGE_SIZE + i + 1}</td>
                      <td className={td}>
                        <Link href={`/console/drives/${d.id}`} className="font-semibold text-slate-900 hover:text-brand-700">{d.name}</Link>
                        <p className="mt-0.5 truncate font-mono text-xs text-slate-500" title={`/drive/${d.code}`}>/drive/{d.code}</p>
                      </td>
                      <td className={td}><StatusBadge status={d.status} /></td>
                      <td className={cn(td, "py-2")}>
                        {roles.length === 0 ? (
                          <div className="py-1 text-sm text-slate-600">
                            <p>No job roles yet, so there are no sections or questions to show.</p>
                            <p className="mt-1 text-xs text-slate-500">
                              Add one from{" "}
                              <Link href="/console/assessments" className="font-medium text-brand-700 hover:underline">Test papers → Add to drive</Link>
                              {" "}or{" "}
                              <Link href={`/console/drives/${d.id}`} className="font-medium text-brand-700 hover:underline">edit this drive</Link>.
                            </p>
                          </div>
                        ) : (
                          <ul className="divide-y divide-slate-100">
                            {roles.map((r) => {
                              const pool = r.test.sections.reduce((x, s) => x + s._count.pool, 0);
                              const perStudent = r.test.sections.reduce((x, s) => x + s.questionCount, 0);
                              return (
                                <li key={r.key} className="py-2">
                                  <div className="flex items-center gap-3">
                                    <Link
                                      href={`/console/questions/by-drive/test/${r.test.id}?drive=${d.id}${r.roleId ? `&role=${r.roleId}` : ""}`}
                                      className="group/row flex min-w-0 flex-1 items-center gap-3 rounded-md px-1 py-0.5 hover:bg-[#fbf6ea]"
                                    >
                                      <span className="min-w-0 flex-1">
                                        <span className="block truncate font-medium text-slate-900">{r.title}</span>
                                        <span className="line-clamp-2 block text-xs text-slate-500">
                                          {r.test.title} · v{r.test.version} · <Clock className="inline h-3 w-3" aria-hidden /> {r.test.durationMinutes} min · {perStudent} per student from {pool}
                                        </span>
                                      </span>
                                      <StatusBadge status={r.test.status} />
                                      <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-brand-700">
                                        All questions <ChevronRight className="h-3.5 w-3.5 transition group-hover/row:translate-x-0.5" aria-hidden />
                                      </span>
                                    </Link>
                                    {canDrives && r.roleId && r.candidates === 0 ? (
                                      <form action={driveRemoveRole.bind(null, d.id, r.roleId)}>
                                        <ConfirmButton message={`Remove the role "${r.title}" from this drive? Its test paper and questions are kept.`} className={cn(icon, "h-7 w-7 hover:bg-red-50 hover:text-red-600")}>
                                          <X className="h-3.5 w-3.5" aria-label={`Remove ${r.title} from this drive`} />
                                        </ConfirmButton>
                                      </form>
                                    ) : (
                                      <span className="w-7 shrink-0" aria-hidden />
                                    )}
                                  </div>
                                  {/* Sections at a glance */}
                                  {r.test.sections.length > 0 ? (
                                    <div className="mt-1.5 flex flex-wrap gap-1.5 pl-1">
                                      {r.test.sections.map((sec) => (
                                        <span key={sec.id} className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-700" title={`Each student gets ${sec.questionCount} of ${sec._count.pool}`}>
                                          {sec.title} <b className="font-semibold tabular-nums">{sec.questionCount}</b>
                                          <span className="text-slate-400">/ {sec._count.pool}</span>
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    <p className="mt-1 pl-1 text-xs text-amber-700">This test paper has no sections yet.</p>
                                  )}
                                  {/* Question preview */}
                                  {pool > 0 && (
                                    <details className="group/q mt-1.5 pl-1">
                                      <summary className="inline-flex cursor-pointer list-none items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 [&::-webkit-details-marker]:hidden">
                                        <ChevronRight className="h-3.5 w-3.5 transition group-open/q:rotate-90" aria-hidden /> Show questions
                                      </summary>
                                      <div className="mt-2 space-y-3 rounded-lg border border-slate-200 bg-white p-3">
                                        {r.test.sections.map((sec) => (
                                          <div key={sec.id}>
                                            <p className="mb-1 text-xs font-semibold text-slate-800">
                                              {sec.title} <span className="font-normal text-slate-500">· {sec._count.pool} question{sec._count.pool === 1 ? "" : "s"}</span>
                                            </p>
                                            {sec.pool.length === 0 ? (
                                              <p className="text-xs text-slate-500">No questions yet.</p>
                                            ) : (
                                              <ol className="space-y-1">
                                                {sec.pool.map(({ question: qn }, k) => (
                                                  <li key={qn.id} className="flex items-start gap-2 text-xs">
                                                    <span className="w-5 shrink-0 text-right tabular-nums text-slate-400">{k + 1}.</span>
                                                    <Link href={`/console/questions/${qn.id}`} className="line-clamp-1 flex-1 text-slate-700 hover:text-brand-700">{stripMarkdown(qn.stem)}</Link>
                                                    <span className={cn("shrink-0 rounded px-1.5 text-[10px] font-medium", qn.difficulty === "EASY" ? "bg-emerald-50 text-emerald-700" : qn.difficulty === "HARD" ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700")}>
                                                      {qn.difficulty.charAt(0) + qn.difficulty.slice(1).toLowerCase()}
                                                    </span>
                                                  </li>
                                                ))}
                                              </ol>
                                            )}
                                            {sec._count.pool > sec.pool.length && (
                                              <Link href={`/console/questions/by-drive/test/${r.test.id}?drive=${d.id}${r.roleId ? `&role=${r.roleId}` : ""}#section-${sec.id}`} className="mt-1 inline-block pl-7 text-[11px] font-medium text-brand-700 hover:underline">
                                                + {sec._count.pool - sec.pool.length} more
                                              </Link>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    </details>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </td>
                      <td className={cn(td, "text-right tabular-nums")}>
                        <span className="font-semibold text-slate-900">{d._count.candidates.toLocaleString("en-IN")}</span>
                        {d.roles.length > 1 && (
                          <span className="mt-0.5 block text-xs text-slate-500">{d.roles.length} roles</span>
                        )}
                      </td>
                      <td className={cn(td, "text-right")}>
                        <div className="inline-flex items-center gap-0.5">
                          {canDrives && (
                            <form action={driveSetStatus.bind(null, d.id, d.status === "OPEN" ? "CLOSED" : "OPEN")}>
                              <button
                                className={cn(icon, d.status === "OPEN" ? "text-emerald-600 hover:bg-amber-50 hover:text-amber-700" : "hover:bg-emerald-50 hover:text-emerald-700")}
                                title={d.status === "OPEN" ? "Open — click to close registrations" : "Not open — click to open registrations"}
                                aria-label={d.status === "OPEN" ? `Close ${d.name}` : `Open ${d.name}`}
                              >
                                <Power className="h-4 w-4" />
                              </button>
                            </form>
                          )}
                          <Link href={`/console/drives/${d.id}`} className={cn(icon, "hover:bg-slate-100 hover:text-slate-900")} title="Edit drive" aria-label={`Edit ${d.name}`}>
                            <PenLine className="h-4 w-4" />
                          </Link>
                          {canDelete ? (
                            <form action={driveDelete.bind(null, d.id, d._count.candidates > 0)}>
                              <ConfirmButton
                                message={
                                  d._count.candidates === 0
                                    ? `Delete drive "${d.name}"? Its job roles are removed; test papers and questions are kept.`
                                    : `Delete drive "${d.name}" AND its ${d._count.candidates} student(s) with their answers? This cannot be undone.`
                                }
                                className={cn(icon, "hover:bg-red-50 hover:text-red-600")}
                              >
                                <Trash2 className="h-4 w-4" aria-label={`Delete ${d.name}`} />
                              </ConfirmButton>
                            </form>
                          ) : (
                            <span className={cn(icon, "cursor-not-allowed text-slate-300")} title="Has students — only a System Admin can delete it">
                              <Trash2 className="h-4 w-4" aria-hidden />
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ q: q || undefined, status: tab.value === "all" ? undefined : tab.value }} alwaysShowControls />
      </Card>
    </>
  );
}
