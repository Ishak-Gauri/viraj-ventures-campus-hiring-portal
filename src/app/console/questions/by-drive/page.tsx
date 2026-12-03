import Link from "next/link";
import { BriefcaseBusiness, ChevronRight, Clock, FolderOpen, Layers, Lock, Play, Trash2 } from "lucide-react";
import { can } from "@/lib/permissions";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteOneQuestion, driveDelete, driveRemoveRole, driveSetStatus, removeFromSection, setQuestionActive } from "./actions";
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
const PAGE_SIZE = 8;
const SHOW_PER_SECTION = 200;
const LOCKED = ["PUBLISHED", "ACTIVE", "CLOSED"];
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
      pool: {
        take: SHOW_PER_SECTION,
        orderBy: { addedAt: "asc" as const },
        select: {
          question: { select: { id: true, stem: true, type: true, difficulty: true, marks: true, status: true, _count: { select: { attemptQuestions: true } } } },
        },
      },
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
                    <details key={r.key} open className="group/role overflow-hidden rounded-xl border border-slate-200 bg-white">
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
                        {canDrives && r.roleId && (
                          <div className="flex flex-wrap items-center gap-2 bg-slate-50 px-4 py-2">
                            <span className="text-xs text-slate-500">{r.candidates} candidate(s) in this role</span>
                            {r.candidates === 0 ? (
                              <form action={driveRemoveRole.bind(null, d.id, r.roleId)}>
                                <ConfirmButton message={`Remove the role "${r.title}" from this drive? Its test and questions are kept.`} className={btnRed}>
                                  <Trash2 className="h-3.5 w-3.5" /> Remove role from drive
                                </ConfirmButton>
                              </form>
                            ) : (
                              <span className="text-xs text-slate-400">(role has candidates — cannot be removed)</span>
                            )}
                          </div>
                        )}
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
                              <ol className="max-h-96 space-y-1.5 overflow-y-auto pr-1">
                                {s.pool.map(({ question: qn }, n) => (
                                  <li key={qn.id} className={`flex flex-wrap items-start gap-2 rounded-md px-1 py-1 text-sm hover:bg-slate-50 ${qn.status === "ARCHIVED" ? "opacity-60" : ""}`}>
                                    <span className="w-6 shrink-0 text-right text-xs tabular-nums text-slate-400">{n + 1}.</span>
                                    <Link href={`/console/questions/${qn.id}`} className="min-w-0 flex-1 break-words text-slate-800 hover:text-brand-700">
                                      {stripMarkdown(qn.stem).slice(0, 220)}
                                    </Link>
                                    <span className="hidden shrink-0 gap-1 sm:flex">
                                      <Badge tone="slate">{titleCase(qn.type)}</Badge>
                                      <Badge tone={qn.difficulty === "HARD" ? "red" : qn.difficulty === "MEDIUM" ? "amber" : "green"}>{titleCase(qn.difficulty)}</Badge>
                                      <span className="text-xs tabular-nums text-slate-500">{qn.marks} m</span>
                                    </span>
                                    <span className="flex shrink-0 items-center gap-1">
                                      {qn.status === "APPROVED" ? (
                                        <Badge tone="green">Active</Badge>
                                      ) : (
                                        <Badge tone="slate">{qn.status === "ARCHIVED" ? "Inactive" : titleCase(qn.status)}</Badge>
                                      )}
                                      {LOCKED.includes(r.test.status) ? (
                                        <span className="text-[11px] text-slate-400" title="This test is published. Make a new version to change its questions.">
                                          in live test
                                        </span>
                                      ) : (
                                        <>
                                          <form action={setQuestionActive.bind(null, qn.id, qn.status !== "APPROVED")}>
                                            <button className="h-7 rounded-md border border-slate-300 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50">
                                              {qn.status === "APPROVED" ? "Make inactive" : "Make active"}
                                            </button>
                                          </form>
                                          <form action={removeFromSection.bind(null, r.test.id, s.id, qn.id)}>
                                            <button className="h-7 rounded-md border border-slate-300 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50" title="Remove from this section only">
                                              Remove
                                            </button>
                                          </form>
                                          <form action={deleteOneQuestion.bind(null, qn.id)}>
                                            <ConfirmButton
                                              message={qn._count.attemptQuestions ? "This question was already used in a test, so it will be made inactive instead of deleted. Continue?" : "Delete this question from the bank?"}
                                              className="inline-grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                                            >
                                              <Trash2 className="h-3.5 w-3.5" aria-label="Delete question" />
                                            </ConfirmButton>
                                          </form>
                                        </>
                                      )}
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
