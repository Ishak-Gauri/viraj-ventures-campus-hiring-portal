import Link from "next/link";
import type { EvalStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { AnswerCard } from "@/components/answer-card";
import { DriveFilter } from "@/components/drive-filter";
import { cn } from "@/lib/utils";
import { Pagination, pageOf } from "@/components/pagination";
import { ConfirmButton } from "@/components/confirm-button";
import { Trash2 } from "lucide-react";
import { removeFromQueue } from "./actions";
import { EditReviewButton } from "./edit-button";

export const metadata = { title: "Review queue" };

const TABS: { key: string; label: string; statuses: EvalStatus[] }[] = [
  { key: "needs", label: "Needs review", statuses: ["NEEDS_REVIEW", "AI_FAILED"] },
  { key: "ai", label: "AI-scored (spot check)", statuses: ["AI_SCORED"] },
  { key: "done", label: "Reviewed", statuses: ["REVIEWED"] },
];

export default async function ReviewQueue({ searchParams }: { searchParams: Promise<{ drive?: string; tab?: string; page?: string }> }) {
  const user = await requireStaff("scores.review");
  const sp = await searchParams;
  const tab = TABS.find((t) => t.key === sp.tab) ?? TABS[0];
  const page = pageOf(sp.page);
  const PAGE_SIZE = 10;
  const showIdentity = can(user.role, "candidates.view"); // evaluators review anonymously

  const baseWhere = {
    reviewHiddenAt: null, // answers removed with Delete never come back to the queue
    attempt: sp.drive ? { candidate: { driveId: sp.drive } } : {},
  };
  const [drives, counts, rows] = await Promise.all([
    prisma.drive.findMany({ select: { id: true, name: true }, orderBy: { createdAt: "desc" } }),
    Promise.all(TABS.map((t) => prisma.attemptQuestion.count({ where: { ...baseWhere, evalStatus: { in: t.statuses } } }))),
    prisma.attemptQuestion.findMany({
      where: { ...baseWhere, evalStatus: { in: tab.statuses } },
      orderBy: [{ aiConfidence: { sort: "asc", nulls: "first" } }, { attempt: { submittedAt: "asc" } }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        reviews: { orderBy: { createdAt: "desc" }, include: { reviewer: { select: { name: true } } } },
        attempt: { select: { id: true, candidate: { select: { id: true, fullName: true, rollNumber: true } } } },
      },
    }),
  ]);

  return (
    <>
      <PageHeader
        title="Review queue"
        description="Low-confidence, flagged or failed AI evaluations, plus a random quality-control sample. Oldest submissions first."
        actions={<DriveFilter drives={drives} value={sp.drive} />}
      />
      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {TABS.map((t, i) => (
          <Link
            key={t.key}
            role="tab"
            aria-selected={t.key === tab.key}
            href={`?tab=${t.key}${sp.drive ? `&drive=${sp.drive}` : ""}`}
            className={cn(
              "rounded-lg px-3 py-1.5 text-sm font-medium",
              t.key === tab.key ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50",
            )}
          >
            {t.label} <span className="ml-1 tabular-nums opacity-70">{counts[i]}</span>
          </Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <Card>
          <EmptyState title="Nothing here" description="No answers in this queue right now." />
        </Card>
      ) : (
        <div className="space-y-3">
          <div className="max-h-[70vh] space-y-3 overflow-y-auto overscroll-contain rounded-xl pr-1" aria-label="Answers to review">
            {rows.map((r) => {
              const q = r.snapshot as unknown as { type?: string };
              const subjective = q.type === "SUBJECTIVE";
              return (
                <div key={r.id}>
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-slate-500">
                      {showIdentity ? (
                        <Link href={`/console/candidates/${r.attempt.candidate.id}`} className="font-medium text-brand-700 hover:underline">
                          {r.attempt.candidate.fullName} ({r.attempt.candidate.rollNumber})
                        </Link>
                      ) : (
                        <span>Response #{r.attempt.id.slice(-6).toUpperCase()}</span>
                      )}
                    </p>
                    {subjective && (
                      <div className="flex items-center gap-2">
                        <EditReviewButton targetId={`aq-${r.id}`} />
                        <form action={removeFromQueue.bind(null, r.id)}>
                          <ConfirmButton
                            message={
                              tab.key === "done"
                                ? "Remove this answer from the review queue? The score stays as it is."
                                : `Remove this answer from the review queue? Its score will be accepted as ${r.finalScore ?? r.aiScore ?? 0} / ${(r.snapshot as unknown as { marks: number }).marks}. You can still change it from the candidate's page.`
                            }
                            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-medium text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
                          </ConfirmButton>
                        </form>
                      </div>
                    )}
                  </div>
                  <AnswerCard row={r} canReview defaultOpen={tab.key === "needs"} />
                </div>
              );
            })}
          </div>
          <Card>
            <Pagination page={page} pageSize={PAGE_SIZE} total={counts[TABS.indexOf(tab)]} params={{ tab: tab.key, drive: sp.drive }} />
          </Card>
        </div>
      )}
    </>
  );
}
