import Link from "next/link";
import { BriefcaseBusiness, ChevronRight, Clock, FolderOpen, Lock, Play, Trash2 } from "lucide-react";
import { can } from "@/lib/permissions";
import { ConfirmButton } from "@/components/confirm-button";
import { driveDelete, driveRemoveRole, driveSetStatus } from "./actions";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { SearchBar } from "@/components/search-bar";
import { Pagination, pageOf } from "@/components/pagination";
import { QuestionTabs } from "@/components/question-tabs";

export const metadata = { title: "Questions by drive" };
export const dynamic = "force-dynamic";
const PAGE_SIZE = 8;
const btn = "inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-xs font-medium transition";
const btnGhost = `${btn} border-slate-300 bg-white text-slate-700 hover:bg-slate-50`;
const btnRed = `${btn} border-red-200 bg-white text-red-700 hover:bg-red-50`;

const testSelect = {
  id: true,
  title: true,
  status: true,
  version: true,
  durationMinutes: true,
  jobRole: { select: { id: true, name: true } },
  sections: {
    orderBy: { order: "asc" as const },
    select: {
      id: true,
      title: true,
      questionCount: true,
      _count: { select: { pool: true } },
    },
  },
};

/** Question bank organised the way HR thinks about it: Drive → Job role → Test sections → Questions. */
export default async function QuestionsByDrive({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const user = await requireStaff("questions.manage");
  const canDrives = can(user.role, "drives.manage");
  const canDeleteAll = can(user.role, "candidates.delete");
  const sp = await searchParams;
  const q = sp.q?.trim() ?? "";
  const page = pageOf(sp.page);
  const where = {
    status: { not: "ARCHIVED" as const },
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { code: { contains: q, mode: "insensitive" as const } }] } : {}),
  };

  const [drives, total] = await Promise.all([
    prisma.drive.findMany({
      where,
      orderBy: { createdAt: "desc" },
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
  ]);

  return (
    <>
      <PageHeader
        title="Questions by drive"
        description="Open a drive, then click a job role to see the questions its test uses."
      />
      <QuestionTabs active="drive" />
      <div className="mb-4 max-w-xl">
        <SearchBar placeholder="Search drive name or link" value={q} />
      </div>

      {drives.length === 0 ? (
        <Card>
          <EmptyState title="No drives found" description={q ? `Nothing matches “${q}”.` : "Create a recruitment drive first."} />
        </Card>
      ) : (
        <div className="space-y-4">
          {drives.map((d) => {
            const roles =
              d.roles.length > 0
                ? d.roles.map((r) => ({ key: r.id, roleId: r.id as string | null, candidates: r._count.candidates, title: r.title, test: r.assessment }))
                : d.assessment
                  ? [{ key: "common", roleId: null as string | null, candidates: 0, title: "All candidates (common test)", test: d.assessment }]
                  : [];
            const totalQ = roles.reduce((a, r) => a + r.test.sections.reduce((x, s) => x + s._count.pool, 0), 0);
            return (
              <details key={d.id} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-5 py-4 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
                  <ChevronRight className="h-5 w-5 shrink-0 text-slate-400 transition group-open:rotate-90" aria-hidden />
                  <FolderOpen className="h-5 w-5 shrink-0 text-brand-600" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block break-words text-base font-semibold text-slate-900">{d.name}</span>
                    <span className="block text-xs text-slate-500">
                      /drive/{d.code} · {roles.length} role(s) · {totalQ} question(s) in pools · {d._count.candidates} candidate(s)
                    </span>
                  </span>
                  <StatusBadge status={d.status} />
                  <Link href={`/console/drives/${d.id}`} className="text-sm font-medium text-brand-700 hover:underline">
                    Edit drive
                  </Link>
                </summary>

                <div className="space-y-3 border-t border-slate-200 bg-slate-50/60 p-4 sm:p-5">
                  {canDrives && (
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="mr-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Drive:</span>
                      {d.status !== "OPEN" ? (
                        <form action={driveSetStatus.bind(null, d.id, "OPEN")}>
                          <button className={`${btn} border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50`}>
                            <Play className="h-3.5 w-3.5" /> Make active (open)
                          </button>
                        </form>
                      ) : (
                        <form action={driveSetStatus.bind(null, d.id, "CLOSED")}>
                          <button className={btnGhost}>
                            <Lock className="h-3.5 w-3.5" /> Make inactive (close)
                          </button>
                        </form>
                      )}
                      {d._count.candidates === 0 ? (
                        <form action={driveDelete.bind(null, d.id, false)}>
                          <ConfirmButton message={`Delete drive "${d.name}"?`} className={btnRed}>
                            <Trash2 className="h-3.5 w-3.5" /> Delete drive
                          </ConfirmButton>
                        </form>
                      ) : canDeleteAll ? (
                        <form action={driveDelete.bind(null, d.id, true)}>
                          <ConfirmButton
                            message={`Delete drive "${d.name}" AND its ${d._count.candidates} candidate(s) with their answers? This cannot be undone.`}
                            className={btnRed}
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Delete drive + {d._count.candidates} candidate(s)
                          </ConfirmButton>
                        </form>
                      ) : null}
                    </div>
                  )}
                  {roles.length === 0 && (
                    <p className="text-sm text-slate-500">
                      No job roles or test yet.{" "}
                      <Link href={`/console/drives/${d.id}`} className="font-medium text-brand-700 hover:underline">
                        Add roles to this drive
                      </Link>
                    </p>
                  )}
                  {roles.map((r) => (
                    <div key={r.key} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 transition hover:border-brand-300 hover:shadow-sm">
                      <Link
                        href={`/console/questions/by-drive/test/${r.test.id}?drive=${d.id}${r.roleId ? `&role=${r.roleId}` : ""}`}
                        className="flex min-w-0 flex-1 items-center gap-3"
                      >
                        <BriefcaseBusiness className="h-5 w-5 shrink-0 text-brand-600" aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="block break-words font-semibold text-slate-900">{r.title}</span>
                          <span className="block text-xs text-slate-500">
                            Test: {r.test.title} (v{r.test.version}) · <Clock className="inline h-3 w-3" aria-hidden /> {r.test.durationMinutes} min ·{" "}
                            {r.test.sections.reduce((x, s) => x + s._count.pool, 0)} question(s) in {r.test.sections.length} section(s)
                            {r.roleId ? ` · ${r.candidates} candidate(s)` : ""}
                          </span>
                        </span>
                        <StatusBadge status={r.test.status} />
                        <span className="inline-flex items-center gap-1 whitespace-nowrap text-sm font-medium text-brand-700">
                          View questions <ChevronRight className="h-4 w-4" aria-hidden />
                        </span>
                      </Link>
                      {canDrives && r.roleId && r.candidates === 0 && (
                        <form action={driveRemoveRole.bind(null, d.id, r.roleId)}>
                          <ConfirmButton message={`Remove the role "${r.title}" from this drive? Its test and questions are kept.`} className={btnRed}>
                            <Trash2 className="h-3.5 w-3.5" /> Remove
                          </ConfirmButton>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              </details>
            );
          })}
        </div>
      )}
      <div className="mt-4 rounded-xl border border-slate-200 bg-white">
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ q: q || undefined }} />
      </div>
    </>
  );
}
