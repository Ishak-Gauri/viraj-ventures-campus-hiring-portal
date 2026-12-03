import Link from "next/link";
import { BriefcaseBusiness, ChevronRight, Clock, FolderOpen, Layers } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { SearchBar } from "@/components/search-bar";
import { Pagination, pageOf } from "@/components/pagination";
import { QuestionTabs } from "@/components/question-tabs";
import { stripMarkdown } from "@/components/rich-text";
import { titleCase } from "@/lib/utils";

export const metadata = { title: "Questions by drive" };
export const dynamic = "force-dynamic";
const PAGE_SIZE = 5;
const SHOW_PER_SECTION = 40;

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
      pool: {
        take: SHOW_PER_SECTION,
        orderBy: { addedAt: "asc" as const },
        select: {
          question: { select: { id: true, stem: true, type: true, difficulty: true, marks: true, status: true } },
        },
      },
    },
  },
};

/** Question bank organised the way HR thinks about it: Drive → Job role → Test sections → Questions. */
export default async function QuestionsByDrive({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await requireStaff("questions.manage");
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
        roles: { orderBy: { order: "asc" }, select: { id: true, title: true, assessment: { select: testSelect } } },
      },
    }),
    prisma.drive.count({ where }),
  ]);

  return (
    <>
      <PageHeader
        title="Question bank"
        description="See which questions each drive uses: open a drive, then a job role, then its test sections."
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
          {drives.map((d, i) => {
            const roles =
              d.roles.length > 0
                ? d.roles.map((r) => ({ key: r.id, title: r.title, test: r.assessment }))
                : d.assessment
                  ? [{ key: "common", title: "All candidates (common test)", test: d.assessment }]
                  : [];
            const totalQ = roles.reduce((a, r) => a + r.test.sections.reduce((x, s) => x + s._count.pool, 0), 0);
            return (
              <details key={d.id} open={i === 0} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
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
                  {roles.length === 0 && (
                    <p className="text-sm text-slate-500">
                      No job roles or test yet.{" "}
                      <Link href={`/console/drives/${d.id}`} className="font-medium text-brand-700 hover:underline">
                        Add roles to this drive
                      </Link>
                    </p>
                  )}
                  {roles.map((r) => (
                    <details key={r.key} className="group/role overflow-hidden rounded-xl border border-slate-200 bg-white">
                      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-3 px-4 py-3 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition group-open/role:rotate-90" aria-hidden />
                        <BriefcaseBusiness className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
                        <span className="min-w-0 flex-1">
                          <span className="block break-words font-semibold text-slate-900">{r.title}</span>
                          <span className="block text-xs text-slate-500">
                            Test: {r.test.title} (v{r.test.version}) · <Clock className="inline h-3 w-3" aria-hidden /> {r.test.durationMinutes} min
                            {r.test.jobRole ? ` · bank: ${r.test.jobRole.name}` : ""}
                          </span>
                        </span>
                        <StatusBadge status={r.test.status} />
                        <Link href={`/console/assessments/${r.test.id}`} className="text-sm font-medium text-brand-700 hover:underline">
                          Open test
                        </Link>
                      </summary>

                      <div className="divide-y divide-slate-100 border-t border-slate-200">
                        {r.test.sections.length === 0 && <p className="px-4 py-3 text-sm text-slate-500">This test has no sections yet.</p>}
                        {r.test.sections.map((s) => (
                          <div key={s.id} className="px-4 py-3">
                            <p className="mb-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-800">
                              <Layers className="h-4 w-4 text-slate-400" aria-hidden /> {s.title}
                              <span className="text-xs font-normal text-slate-500">
                                each student gets {s.questionCount} of {s._count.pool} question(s)
                              </span>
                            </p>
                            {s.pool.length === 0 ? (
                              <p className="text-xs text-slate-500">No questions in this section.</p>
                            ) : (
                              <ol className="space-y-1.5">
                                {s.pool.map(({ question: qn }, n) => (
                                  <li key={qn.id} className="flex items-start gap-2 text-sm">
                                    <span className="w-6 shrink-0 text-right text-xs tabular-nums text-slate-400">{n + 1}.</span>
                                    <Link href={`/console/questions/${qn.id}`} className="min-w-0 flex-1 break-words text-slate-800 hover:text-brand-700">
                                      {stripMarkdown(qn.stem).slice(0, 220)}
                                    </Link>
                                    <span className="hidden shrink-0 gap-1 sm:flex">
                                      <Badge tone="slate">{titleCase(qn.type)}</Badge>
                                      <Badge tone={qn.difficulty === "HARD" ? "red" : qn.difficulty === "MEDIUM" ? "amber" : "green"}>{titleCase(qn.difficulty)}</Badge>
                                      <span className="text-xs tabular-nums text-slate-500">{qn.marks} m</span>
                                    </span>
                                  </li>
                                ))}
                              </ol>
                            )}
                            {s._count.pool > s.pool.length && (
                              <Link href={`/console/assessments/${r.test.id}/pool/${s.id}`} className="mt-2 inline-block text-xs font-medium text-brand-700 hover:underline">
                                Show all {s._count.pool} questions →
                              </Link>
                            )}
                          </div>
                        ))}
                      </div>
                    </details>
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
