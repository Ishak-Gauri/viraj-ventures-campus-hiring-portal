import Link from "next/link";
import { Prisma } from "@prisma/client";
import { CalendarCheck, CalendarX, CheckCircle2, ClipboardCheck, Hourglass, Trash2, UserPlus, XCircle } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { Card, CardBody, CardHeader, PageHeader, StatCard } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { DriveFilter } from "@/components/drive-filter";
import { formatDateTime, pct } from "@/lib/utils";
import { ROLE_LABELS } from "@/lib/permissions";
import { DecisionSelect } from "./candidates/decision-select";
import { deleteCandidateQuick } from "./candidates/actions";
import { ConfirmButton } from "@/components/confirm-button";

export const metadata = { title: "Dashboard" };

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ drive?: string }> }) {
  const user = await requireStaff("dashboard.view");
  const { drive } = await searchParams;
  const where: Prisma.AttemptWhereInput = drive ? { candidate: { driveId: drive } } : {};

  const canDecide = can(user.role, "candidates.decide");
  const [awaiting, awaitingCount] = canDecide
    ? await Promise.all([
        prisma.attempt.findMany({
          where: { ...where, state: "EVALUATED", hrDecision: "UNDECIDED" },
          orderBy: [{ percentage: { sort: "desc", nulls: "last" } }],
          take: 10,
          select: {
            id: true,
            percentage: true,
            recommendation: true,
            hrDecision: true,
            candidate: { select: { id: true, fullName: true, college: true, role: { select: { title: true } } } },
          },
        }),
        prisma.attempt.count({ where: { ...where, state: "EVALUATED", hrDecision: "UNDECIDED" } }),
      ])
    : [[], 0];
  const nowTs = new Date();
  const [openDrives, closedDrives] = await Promise.all([
    prisma.drive.count({ where: { status: "OPEN", OR: [{ endsAt: null }, { endsAt: { gt: nowTs } }] } }),
    prisma.drive.count({ where: { OR: [{ status: "CLOSED" }, { status: "OPEN", endsAt: { lte: nowTs } }] } }),
  ]);
  const [drives, byState, byRec, pendingReview, recent, buckets] = await Promise.all([
    prisma.drive.findMany({ where: { status: { not: "ARCHIVED" } }, select: { id: true, name: true }, orderBy: { createdAt: "desc" } }),
    prisma.attempt.groupBy({ by: ["state"], where, _count: { _all: true } }),
    prisma.attempt.groupBy({ by: ["recommendation"], where: { ...where, state: "EVALUATED" }, _count: { _all: true } }),
    prisma.attemptQuestion.count({ where: { evalStatus: { in: ["NEEDS_REVIEW", "AI_FAILED"] }, attempt: where } }),
    prisma.attempt.findMany({
      where: { ...where, submittedAt: { not: null } },
      orderBy: { submittedAt: "desc" },
      take: 5,
      select: {
        id: true,
        submittedAt: true,
        percentage: true,
        state: true,
        recommendation: true,
        candidate: { select: { id: true, fullName: true, college: true, drive: { select: { name: true } }, role: { select: { title: true } } } },
      },
    }),
    prisma.$queryRaw<{ bucket: number; n: bigint }[]>`
      SELECT LEAST(width_bucket(a.percentage, 0, 100, 10), 10) AS bucket, count(*) AS n
      FROM "Attempt" a JOIN "Candidate" c ON c.id = a."candidateId"
      WHERE a.state = 'EVALUATED' ${drive ? Prisma.sql`AND c."driveId" = ${drive}` : Prisma.empty}
      GROUP BY 1 ORDER BY 1`,
  ]);

  const s = Object.fromEntries(byState.map((x) => [x.state, x._count._all])) as Record<string, number>;
  const r = Object.fromEntries(byRec.map((x) => [x.recommendation ?? "NONE", x._count._all])) as Record<string, number>;
  const registered = Object.values(s).reduce((a, b) => a + b, 0);
  const started = registered - (s.REGISTERED ?? 0);
  const completed = (s.SUBMITTED ?? 0) + (s.EVALUATING ?? 0) + (s.EVALUATED ?? 0);
  const dist = Array.from({ length: 10 }, (_, i) => Number(buckets.find((b) => Number(b.bucket) === i + 1)?.n ?? 0));
  const maxDist = Math.max(1, ...dist);

  return (
    <>
      <PageHeader
        title={user.role === "HR" ? "HR Dashboard" : `Welcome, ${user.name.split(" ")[0]}`}
        description={`${ROLE_LABELS[user.role]} · recruitment funnel, evaluations and decisions at a glance.`}
        actions={<DriveFilter drives={drives} value={drive} />}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard label="Registered" value={registered} icon={<UserPlus className="h-5 w-5" />} tone="brand" />
        <Link href="/console/drives" className="block rounded-xl transition hover:-translate-y-0.5 hover:shadow-md">
          <StatCard
            label="Open campus drives"
            value={openDrives}
            hint={`${s.IN_PROGRESS ?? 0} candidate(s) taking a test now · ${started} started`}
            icon={<CalendarCheck className="h-5 w-5" />}
            tone="amber"
          />
        </Link>
        <Link href="/console/drives" className="block rounded-xl transition hover:-translate-y-0.5 hover:shadow-md">
          <StatCard
            label="Closed campus drives"
            value={closedDrives}
            hint={`${completed} test(s) completed${registered ? ` · ${((completed / registered) * 100).toFixed(1)}% completion` : ""}`}
            icon={<CalendarX className="h-5 w-5" />}
            tone="green"
          />
        </Link>
        <StatCard label="Qualified" value={r.QUALIFIED ?? 0} hint={`${r.CONDITIONALLY_SELECTED ?? 0} conditionally selected`} icon={<CheckCircle2 className="h-5 w-5" />} tone="green" />
        <StatCard label="Not qualified" value={r.NOT_QUALIFIED ?? 0} icon={<XCircle className="h-5 w-5" />} tone="red" />
        <StatCard
          label="Pending review"
          value={(r.PENDING_HR_REVIEW ?? 0) + (s.EVALUATING ?? 0) + (s.SUBMITTED ?? 0)}
          hint={`${pendingReview} answer(s) in the review queue`}
          icon={<Hourglass className="h-5 w-5" />}
          tone="amber"
        />
      </div>

      {canDecide && (
        <Card className="mt-6">
          <CardHeader
            title="Awaiting your decision"
            description={`${awaitingCount} evaluated candidate(s) without a final HR decision — highest scores first.`}
            actions={
              <Link href="/console/candidates?state=EVALUATED&decision=UNDECIDED" className="text-sm font-medium text-brand-700 hover:underline">
                View all
              </Link>
            }
          />
          {awaiting.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">Nothing pending. 🎉</p>
          ) : (
            <Table className="min-w-[640px]">
              <THead>
                <tr>
                  <TH>Candidate</TH>
                  <TH>Role</TH>
                  <TH className="text-right">Score</TH>
                  <TH>Recommendation</TH>
                  <TH>Decision</TH>
                </tr>
              </THead>
              <TBody>
                {awaiting.map((a) => (
                  <TR key={a.id}>
                    <TD>
                      <Link href={`/console/candidates/${a.candidate.id}`} className="font-medium text-slate-900 hover:text-brand-700">{a.candidate.fullName}</Link>
                      <p className="text-xs text-slate-500">{a.candidate.college}</p>
                    </TD>
                    <TD className="text-sm">{a.candidate.role?.title ?? "—"}</TD>
                    <TD className="text-right font-semibold tabular-nums">{pct(a.percentage)}</TD>
                    <TD><StatusBadge status={a.recommendation} /></TD>
                    <TD><DecisionSelect attemptId={a.id} candidateId={a.candidate.id} current={a.hrDecision} /></TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
      )}

      <div className="mt-6 grid gap-6 xl:grid-cols-5">
        <Card className="xl:col-span-2">
          <CardHeader title="Score distribution" description="Evaluated candidates by overall percentage" />
          <CardBody>
            <div className="flex h-48 items-end gap-1.5" role="img" aria-label="Histogram of candidate scores">
              {dist.map((n, i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[10px] tabular-nums text-slate-500">{n || ""}</span>
                  <div className="w-full rounded-t bg-brand-500/80" style={{ height: `${(n / maxDist) * 100}%`, minHeight: n ? 4 : 0 }} />
                </div>
              ))}
            </div>
            <div className="mt-1 flex gap-1.5 text-[10px] text-slate-500">
              {dist.map((_, i) => (
                <span key={i} className="flex-1 text-center">
                  {i * 10}
                </span>
              ))}
            </div>
          </CardBody>
        </Card>

        <Card className="xl:col-span-3">
          <CardHeader
            title="Latest submissions"
            actions={
              can(user.role, "candidates.view") && (
                <Link href={drive ? `/console/candidates?drive=${drive}` : "/console/candidates"} className="text-sm font-medium text-brand-700 hover:underline">
                  View all →
                </Link>
              )
            }
          />
          {recent.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No submissions yet.</p>
          ) : (
            <Table className="min-w-[760px]">
              <THead>
                <tr>
                  <TH>Candidate</TH>
                  <TH>Drive / role</TH>
                  <TH>Submitted</TH>
                  <TH>Score</TH>
                  <TH>Result</TH>
                  {can(user.role, "candidates.delete") && <TH className="text-right">Delete</TH>}
                </tr>
              </THead>
              <TBody>
                {recent.map((a) => (
                  <TR key={a.id}>
                    <TD>
                      {can(user.role, "candidates.view") ? (
                        <Link href={`/console/candidates/${a.candidate.id}`} className="font-medium text-slate-900 hover:text-brand-700">
                          {a.candidate.fullName}
                        </Link>
                      ) : (
                        <span className="font-medium">{a.candidate.fullName}</span>
                      )}
                      <p className="text-xs text-slate-500">{a.candidate.college}</p>
                    </TD>
                    <TD>
                      <p className="text-sm text-slate-800">{a.candidate.drive.name}</p>
                      {a.candidate.role && <p className="text-xs text-slate-500">{a.candidate.role.title}</p>}
                    </TD>
                    <TD className="text-xs">{formatDateTime(a.submittedAt)}</TD>
                    <TD className="tabular-nums">{pct(a.percentage)}</TD>
                    <TD>{a.state === "EVALUATED" ? <StatusBadge status={a.recommendation} /> : <StatusBadge status={a.state} />}</TD>
                    {can(user.role, "candidates.delete") && (
                      <TD className="text-right">
                        <form action={deleteCandidateQuick.bind(null, a.candidate.id)}>
                          <ConfirmButton
                            message={`Delete ${a.candidate.fullName} and their test answers? This cannot be undone.`}
                            className="inline-grid h-8 w-8 place-items-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" aria-label="Delete candidate" />
                          </ConfirmButton>
                        </form>
                      </TD>
                    )}
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </Card>
      </div>

      {pendingReview > 0 && can(user.role, "scores.review") && (
        <Link
          href="/console/review"
          className="mt-6 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-amber-900 hover:bg-amber-100"
        >
          <span className="flex items-center gap-2 font-medium">
            <ClipboardCheck className="h-5 w-5" aria-hidden /> {pendingReview} subjective answer(s) need human review
          </span>
          <span className="text-sm">Open review queue →</span>
        </Link>
      )}
    </>
  );
}
