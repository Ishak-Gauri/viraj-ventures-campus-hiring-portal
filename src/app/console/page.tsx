import Link from "next/link";
import { Fragment } from "react";
import { Prisma } from "@prisma/client";
import {
  BriefcaseBusiness,
  CalendarCheck,
  CalendarX,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileText,
  Hourglass,
  PlayCircle,
  Trophy,
  UserPlus,
  Users,
  XCircle,
} from "lucide-react";
import { ShareLink } from "@/components/share-link";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { Card, CardHeader, PageHeader, StatCard } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { DriveFilter } from "@/components/drive-filter";
import { DrivePicker } from "@/components/drive-picker";
import { formatDateTime, pct } from "@/lib/utils";
import { ROLE_LABELS } from "@/lib/permissions";
import { DecisionSelect } from "./candidates/decision-select";

export const metadata = { title: "Dashboard" };

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ drive?: string; role?: string }>;
}) {
  const user = await requireStaff("dashboard.view");
  const { drive, role } = await searchParams;
  const driveRoles = drive
    ? await prisma.driveRole.findMany({
        where: { driveId: drive },
        orderBy: { order: "asc" },
        select: { id: true, title: true },
      })
    : [];
  const testSel = {
    select: {
      id: true,
      title: true,
      version: true,
      status: true,
      durationMinutes: true,
      passPercentage: true,
      publishedSnapshot: true,
    },
  } as const;
  const driveInfo = drive
    ? await prisma.drive.findUnique({
        where: { id: drive },
        select: {
          id: true,
          name: true,
          code: true,
          status: true,
          startsAt: true,
          endsAt: true,
          assessment: testSel,
          roles: {
            orderBy: { order: "asc" },
            select: { id: true, title: true, assessment: testSel },
          },
        },
      })
    : null;
  const roleSel =
    role && driveRoles.some((r) => r.id === role)
      ? driveRoles.find((r) => r.id === role)!
      : null;
  const where: Prisma.AttemptWhereInput = drive
    ? {
        candidate: {
          driveId: drive,
          ...(roleSel ? { roleId: roleSel.id } : {}),
        },
      }
    : {};
  /** Link to the candidates list with the same drive / role filter plus extra filters. */
  const listHref = (extra: Record<string, string> = {}) => {
    const p = new URLSearchParams({
      ...(drive ? { drive } : {}),
      ...(roleSel ? { role: roleSel.title } : {}),
      ...extra,
    });
    const q = p.toString();
    return `/console/candidates${q ? `?${q}` : ""}`;
  };

  const canDecide = can(user.role, "candidates.decide");
  const [awaiting, awaitingCount] = canDecide
    ? await Promise.all([
        prisma.attempt.findMany({
          where: { ...where, state: "EVALUATED", hrDecision: "UNDECIDED" },
          // Latest submissions first, so newly finished candidates always appear at the top.
          orderBy: [
            { submittedAt: { sort: "desc", nulls: "last" } },
            { percentage: { sort: "desc", nulls: "last" } },
          ],
          // A short preview; "View all" opens the full, filterable list.
          take: 8,
          select: {
            id: true,
            percentage: true,
            totalScore: true,
            maxScore: true,
            submittedAt: true,
            recommendation: true,
            hrDecision: true,
            candidate: {
              select: {
                id: true,
                fullName: true,
                college: true,
                driveId: true,
                drive: { select: { name: true } },
                role: { select: { title: true } },
              },
            },
          },
        }),
        prisma.attempt.count({
          where: { ...where, state: "EVALUATED", hrDecision: "UNDECIDED" },
        }),
      ])
    : [[], 0];
  // Scoreboard rank of each waiting candidate inside their own drive (same score = same rank).
  // Worked out in the database for just these few rows, so it stays fast with 10,000+ students.
  const rankRows = awaiting.length
    ? await prisma.$queryRaw<{ id: string; rank: bigint; of: bigint }[]>`
        SELECT a.id,
          (SELECT count(DISTINCT round(a2.percentage::numeric, 2)) FROM "Attempt" a2 JOIN "Candidate" c2 ON c2.id = a2."candidateId"
            WHERE c2."driveId" = c."driveId" AND a2.state = 'EVALUATED' AND round(a2.percentage::numeric, 2) > round(a.percentage::numeric, 2)) + 1 AS rank,
          (SELECT count(*) FROM "Attempt" a3 JOIN "Candidate" c3 ON c3.id = a3."candidateId"
            WHERE c3."driveId" = c."driveId" AND a3.state = 'EVALUATED' AND a3.percentage IS NOT NULL) AS of
        FROM "Attempt" a JOIN "Candidate" c ON c.id = a."candidateId"
        WHERE a.id IN (${Prisma.join(awaiting.map((a) => a.id))}) AND a.percentage IS NOT NULL`
    : [];
  const rankOf = new Map(
    rankRows.map((r) => [r.id, { rank: Number(r.rank), of: Number(r.of) }]),
  );
  const awaitDriveIds = [...new Set(awaiting.map((a) => a.candidate.driveId))];
  // Group the waiting list by drive; drives with the newest submission come first.
  const awaitingByDrive = awaitDriveIds.map((d) => ({
    driveId: d,
    name:
      awaiting.find((a) => a.candidate.driveId === d)?.candidate.drive.name ??
      "—",
    rows: awaiting.filter((a) => a.candidate.driveId === d),
  }));
  const nowTs = new Date();
  const [openDrives, closedDrives] = await Promise.all([
    prisma.drive.count({
      where: {
        status: "OPEN",
        OR: [{ endsAt: null }, { endsAt: { gt: nowTs } }],
      },
    }),
    prisma.drive.count({
      where: {
        OR: [{ status: "CLOSED" }, { status: "OPEN", endsAt: { lte: nowTs } }],
      },
    }),
  ]);
  const [byState, byRec, pendingReview] = await Promise.all([
    prisma.attempt.groupBy({ by: ["state"], where, _count: { _all: true } }),
    prisma.attempt.groupBy({
      by: ["recommendation"],
      where: { ...where, state: "EVALUATED" },
      _count: { _all: true },
    }),
    prisma.attemptQuestion.count({
      where: {
        evalStatus: { in: ["NEEDS_REVIEW", "AI_FAILED"] },
        attempt: where,
      },
    }),
  ]);

  // Drive × role breakdown (respects the drive / role filter)
  const breakdown = await prisma.$queryRaw<
    {
      driveId: string;
      roleId: string | null;
      registered: bigint;
      completed: bigint;
      qualified: bigint;
      notQualified: bigint;
      pending: bigint;
    }[]
  >`
    SELECT c."driveId", c."roleId",
      count(*) AS registered,
      count(*) FILTER (WHERE a.state IN ('SUBMITTED','EVALUATING','EVALUATED')) AS completed,
      count(*) FILTER (WHERE a.state = 'EVALUATED' AND a.recommendation = 'QUALIFIED') AS qualified,
      count(*) FILTER (WHERE a.state = 'EVALUATED' AND a.recommendation = 'NOT_QUALIFIED') AS "notQualified",
      count(*) FILTER (WHERE a.state IN ('SUBMITTED','EVALUATING') OR (a.state = 'EVALUATED' AND a.recommendation = 'PENDING_HR_REVIEW')) AS pending
    FROM "Candidate" c LEFT JOIN "Attempt" a ON a."candidateId" = c.id
    WHERE TRUE ${drive ? Prisma.sql`AND c."driveId" = ${drive}` : Prisma.empty} ${roleSel ? Prisma.sql`AND c."roleId" = ${roleSel.id}` : Prisma.empty}
    GROUP BY 1, 2
    ORDER BY registered DESC
    LIMIT 6`;
  // How many drive × role rows exist in all (the table shows the 6 biggest)
  const [{ groups: bdTotalRaw }] = await prisma.$queryRaw<{ groups: bigint }[]>`
    SELECT count(*) AS groups FROM (SELECT 1 FROM "Candidate" c
      WHERE TRUE ${drive ? Prisma.sql`AND c."driveId" = ${drive}` : Prisma.empty} ${roleSel ? Prisma.sql`AND c."roleId" = ${roleSel.id}` : Prisma.empty}
      GROUP BY c."driveId", c."roleId") g`;
  const bdTotal = Number(bdTotalRaw);
  const [bdDrives, bdRoles] = await Promise.all([
    prisma.drive.findMany({
      where: { id: { in: [...new Set(breakdown.map((b) => b.driveId))] } },
      select: { id: true, name: true },
    }),
    prisma.driveRole.findMany({
      where: {
        id: {
          in: breakdown.map((b) => b.roleId).filter((x): x is string => !!x),
        },
      },
      select: { id: true, title: true },
    }),
  ]);
  const driveName = new Map(bdDrives.map((d) => [d.id, d.name]));
  const roleName = new Map(bdRoles.map((r) => [r.id, r.title]));
  const bdRows = breakdown
    .map((b) => ({
      driveId: b.driveId,
      drive: driveName.get(b.driveId) ?? "—",
      role: b.roleId ? (roleName.get(b.roleId) ?? "—") : "Common test",
      registered: Number(b.registered),
      completed: Number(b.completed),
      qualified: Number(b.qualified),
      notQualified: Number(b.notQualified),
      pending: Number(b.pending),
    }))
    .sort(
      (x, y) => y.registered - x.registered || x.drive.localeCompare(y.drive),
    );
  const cellHref = (
    row: { driveId: string; role: string },
    extra: Record<string, string> = {},
  ) => {
    const p = new URLSearchParams({
      drive: row.driveId,
      ...(row.role !== "Common test" && row.role !== "—"
        ? { role: row.role }
        : {}),
      ...extra,
    });
    return `/console/candidates?${p.toString()}`;
  };

  const s = Object.fromEntries(
    byState.map((x) => [x.state, x._count._all]),
  ) as Record<string, number>;
  const r = Object.fromEntries(
    byRec.map((x) => [x.recommendation ?? "NONE", x._count._all]),
  ) as Record<string, number>;
  const registered = Object.values(s).reduce((a, b) => a + b, 0);
  const started = registered - (s.REGISTERED ?? 0);
  const completed =
    (s.SUBMITTED ?? 0) + (s.EVALUATING ?? 0) + (s.EVALUATED ?? 0);

  return (
    <>
      <PageHeader
        title={
          user.role === "HR"
            ? "HR Dashboard"
            : `Welcome, ${user.name.split(" ")[0]}`
        }
        description={`${ROLE_LABELS[user.role]} · recruitment funnel, evaluations and decisions at a glance.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <DrivePicker
              value={
                driveInfo ? { id: driveInfo.id, name: driveInfo.name } : null
              }
              clear={["role"]}
            />
            {drive && driveRoles.length > 0 && (
              <DriveFilter
                drives={driveRoles.map((r) => ({ id: r.id, name: r.title }))}
                value={roleSel?.id}
                param="role"
                allLabel="All roles"
                label="Filter by job role"
              />
            )}
          </div>
        }
      />

      {driveInfo &&
        (() => {
          const tests = roleSel
            ? driveInfo.roles
                .filter((r) => r.id === roleSel.id)
                .map((r) => ({
                  key: r.id,
                  label: r.title,
                  roleId: r.id as string | null,
                  t: r.assessment,
                }))
            : driveInfo.roles.length
              ? driveInfo.roles.map((r) => ({
                  key: r.id,
                  label: r.title,
                  roleId: r.id as string | null,
                  t: r.assessment,
                }))
              : driveInfo.assessment
                ? [
                    {
                      key: "common",
                      label: "All candidates",
                      roleId: null as string | null,
                      t: driveInfo.assessment,
                    },
                  ]
                : [];
          return (
            <Card className="mb-6 overflow-hidden">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 bg-gradient-to-r from-ink to-[#1d1d22] px-5 py-4 text-white">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-400">
                    {roleSel ? "Job role" : "Drive"}
                  </p>
                  <h2 className="mt-1 break-words text-xl font-semibold">
                    {roleSel ? roleSel.title : driveInfo.name}
                  </h2>
                  <p className="mt-0.5 text-sm text-slate-300">
                    {roleSel ? `${driveInfo.name} · ` : ""}
                    {driveInfo.endsAt
                      ? `registration ends ${formatDateTime(driveInfo.endsAt)}`
                      : "no end date"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={driveInfo.status} />
                  <ShareLink
                    path={`/drive/${driveInfo.code}`}
                    title={driveInfo.name}
                  />
                </div>
              </div>
              {tests.length > 0 && (
                <div className="divide-y divide-slate-100">
                  {tests.map(({ key, label, roleId, t }) => {
                    const nq = (
                      t.publishedSnapshot as { totalQuestions?: number } | null
                    )?.totalQuestions;
                    return (
                      <div
                        key={key}
                        className="grid items-center gap-3 px-5 py-4 text-sm transition hover:bg-slate-50/70 lg:grid-cols-[minmax(0,1fr)_auto_auto]"
                      >
                        {/* Role + test name */}
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-50 ring-1 ring-brand-200">
                            <BriefcaseBusiness
                              className="h-4 w-4 text-brand-700"
                              aria-hidden
                            />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-slate-900">
                              {label}
                            </p>
                            <p className="flex items-center gap-1 truncate text-xs text-slate-500">
                              <FileText
                                className="h-3.5 w-3.5 shrink-0"
                                aria-hidden
                              />{" "}
                              {t.title} · v{t.version}
                            </p>
                          </div>
                        </div>
                        {/* Facts as chips */}
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                            <Clock
                              className="h-3.5 w-3.5 text-slate-500"
                              aria-hidden
                            />{" "}
                            {t.durationMinutes} min
                          </span>
                          {nq ? (
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                              {nq} questions
                            </span>
                          ) : null}
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                            Pass {t.passPercentage}%
                          </span>
                          <StatusBadge status={t.status} />
                        </div>
                        {/* Actions */}
                        <div className="flex flex-wrap items-center gap-1.5 lg:justify-end">
                          <Link
                            href={`/console/questions/by-drive/test/${t.id}?drive=${driveInfo.id}${roleId ? `&role=${roleId}` : ""}`}
                            className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:border-brand-300 hover:text-brand-800"
                          >
                            Questions
                          </Link>
                          <Link
                            href={`/console/assessments/${t.id}`}
                            className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:border-brand-300 hover:text-brand-800"
                          >
                            Open test
                          </Link>
                          <Link
                            href={listHref(
                              roleId && !roleSel ? { role: label } : {},
                            )}
                            className="inline-flex h-8 items-center gap-1 rounded-lg bg-ink px-3 text-xs font-semibold text-brand-300 hover:brightness-125"
                          >
                            <Users className="h-3.5 w-3.5" aria-hidden />{" "}
                            Students
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          );
        })()}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Link
          href={listHref()}
          className="block rounded-xl transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <StatCard
            label="Registered students"
            value={registered}
            hint="Click to see the list"
            icon={<UserPlus className="h-5 w-5" />}
            tone="brand"
          />
        </Link>
        {drive ? (
          <>
            <Link
              href={listHref({ state: "IN_PROGRESS" })}
              className="block rounded-xl transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <StatCard
                label="Taking the test now"
                value={s.IN_PROGRESS ?? 0}
                hint={`${started} started so far · click to see`}
                icon={<PlayCircle className="h-5 w-5" />}
                tone="amber"
              />
            </Link>
            <Link
              href={listHref({ state: "COMPLETED" })}
              className="block rounded-xl transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <StatCard
                label="Test done"
                value={completed}
                hint={`${registered ? `${((completed / registered) * 100).toFixed(0)}% of registered` : "no one yet"} · ${s.REGISTERED ?? 0} not started yet`}
                icon={<CheckCircle2 className="h-5 w-5" />}
                tone="green"
              />
            </Link>
          </>
        ) : (
          <>
            <Link
              href="/console/drives"
              className="block rounded-xl transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <StatCard
                label="Open campus drives"
                value={openDrives}
                hint={`${s.IN_PROGRESS ?? 0} taking a test right now`}
                icon={<CalendarCheck className="h-5 w-5" />}
                tone="amber"
              />
            </Link>
            <Link
              href="/console/drives"
              className="block rounded-xl transition hover:-translate-y-0.5 hover:shadow-md"
            >
              <StatCard
                label="Closed campus drives"
                value={closedDrives}
                hint="Registration has ended"
                icon={<CalendarX className="h-5 w-5" />}
                tone="green"
              />
            </Link>
          </>
        )}
        <Link
          href={listHref({ rec: "QUALIFIED" })}
          className="block rounded-xl transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <StatCard
            label="Qualified students"
            value={r.QUALIFIED ?? 0}
            hint={`${r.CONDITIONALLY_SELECTED ?? 0} conditionally selected · click to see`}
            icon={<CheckCircle2 className="h-5 w-5" />}
            tone="green"
          />
        </Link>
        <Link
          href={listHref({ rec: "NOT_QUALIFIED" })}
          className="block rounded-xl transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <StatCard
            label="Not qualified students"
            value={r.NOT_QUALIFIED ?? 0}
            hint="Click to see the list"
            icon={<XCircle className="h-5 w-5" />}
            tone="red"
          />
        </Link>
        <Link
          href={listHref({ state: "PENDING" })}
          className="block rounded-xl transition hover:-translate-y-0.5 hover:shadow-md"
        >
          <StatCard
            label="Result pending"
            value={
              (r.PENDING_HR_REVIEW ?? 0) +
              (s.EVALUATING ?? 0) +
              (s.SUBMITTED ?? 0)
            }
            hint={`${pendingReview} in review queue · click to see students`}
            icon={<Hourglass className="h-5 w-5" />}
            tone="amber"
          />
        </Link>
      </div>

      {canDecide && (
        <Card className="mt-6">
          <CardHeader
            title="Awaiting your decision"
            description={`${awaitingCount.toLocaleString("en-IN")} evaluated student(s) without a final HR decision.${awaitingCount > awaiting.length ? ` Showing the latest ${awaiting.length}.` : ""}`}
            actions={
              <Link
                href={listHref({ state: "EVALUATED", decision: "UNDECIDED" })}
                className="text-sm font-medium text-brand-700 hover:underline"
              >
                {awaitingCount > awaiting.length
                  ? `View all ${awaitingCount.toLocaleString("en-IN")} →`
                  : "View all"}
              </Link>
            }
          />
          {awaiting.length === 0 ? (
            <div className="flex items-center gap-3 px-5 py-6 text-sm text-slate-600">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden />{" "}
              All caught up. New results that need a decision appear here.
            </div>
          ) : (
            <div className="max-h-[520px] overflow-y-auto overscroll-contain">
              <Table className="min-w-[760px]">
                <THead>
                  <tr>
                    <TH>Candidate</TH>
                    <TH>Submitted</TH>
                    <TH>Role</TH>
                    <TH className="text-right">Score</TH>
                    <TH className="text-center">Rank in drive</TH>
                    <TH>Decision</TH>
                  </tr>
                </THead>
                <TBody>
                  {awaitingByDrive.map((g) => (
                    <Fragment key={g.driveId}>
                      <tr className="bg-slate-50">
                        <td
                          colSpan={6}
                          className="border-y border-slate-200 px-4 py-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                              <BriefcaseBusiness
                                className="h-4 w-4 text-brand-700"
                                aria-hidden
                              />{" "}
                              {g.name}
                              <span className="rounded-full bg-white px-2 py-0.5 text-xs font-medium text-slate-600 ring-1 ring-slate-200">
                                {g.rows.length} waiting
                              </span>
                            </span>
                            <Link
                              href={`/console/scoreboard?drive=${g.driveId}`}
                              className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline"
                            >
                              <Trophy className="h-3.5 w-3.5" aria-hidden />{" "}
                              Scoreboard
                            </Link>
                          </div>
                        </td>
                      </tr>
                      {g.rows.map((a) => {
                        const r = rankOf.get(a.id);
                        return (
                          <TR key={a.id}>
                            <TD>
                              <Link
                                href={`/console/candidates/${a.candidate.id}`}
                                className="font-medium text-slate-900 hover:text-brand-700"
                              >
                                {a.candidate.fullName}
                              </Link>
                              <p className="text-xs text-slate-500">
                                {a.candidate.college}
                              </p>
                            </TD>
                            <TD className="whitespace-nowrap text-xs text-slate-600">
                              {a.submittedAt
                                ? formatDateTime(a.submittedAt)
                                : "—"}
                              {a.submittedAt &&
                                nowTs.getTime() - a.submittedAt.getTime() <
                                  24 * 3600_000 && (
                                  <span className="ml-1.5 rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                    New
                                  </span>
                                )}
                            </TD>
                            <TD className="text-sm">
                              {a.candidate.role?.title ?? "—"}
                            </TD>
                            <TD className="text-right tabular-nums">
                              <span className="text-base font-semibold text-slate-900">
                                {a.totalScore ?? "—"}
                                <span className="text-sm font-normal text-slate-500">
                                  {" "}
                                  / {a.maxScore ?? "—"}
                                </span>
                              </span>
                              <span className="block text-xs text-slate-500">
                                {pct(a.percentage)}
                              </span>
                            </TD>
                            <TD className="text-center">
                              {r ? (
                                <span
                                  className={
                                    r.rank === 1
                                      ? "inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-sm font-semibold text-amber-900"
                                      : r.rank <= 3
                                        ? "inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-sm font-semibold text-slate-800"
                                        : "inline-flex items-center gap-1 px-2.5 py-0.5 text-sm font-semibold tabular-nums text-slate-700"
                                  }
                                >
                                  {r.rank === 1 && (
                                    <Trophy
                                      className="h-3.5 w-3.5"
                                      aria-hidden
                                    />
                                  )}
                                  #{r.rank}
                                  <span className="text-xs font-normal text-slate-500">
                                    / {r.of}
                                  </span>
                                </span>
                              ) : (
                                "—"
                              )}
                            </TD>
                            <TD>
                              <DecisionSelect
                                attemptId={a.id}
                                candidateId={a.candidate.id}
                                current={a.hrDecision}
                              />
                            </TD>
                          </TR>
                        );
                      })}
                    </Fragment>
                  ))}
                </TBody>
              </Table>
            </div>
          )}
        </Card>
      )}

      <Card className="mt-6">
        <CardHeader
          title="Students by drive and job role"
          description={
            bdTotal > 6
              ? "The 6 biggest groups. Click any number to see those students."
              : "Click any number to see those students. Full analytics are in Drive reports and the Scoreboard."
          }
        />
        {bdRows.length === 0 ? (
          <div className="px-5 py-6 text-sm text-slate-600">
            No students have registered yet. Share a drive’s candidate link with
            a college to get started.
          </div>
        ) : (
          <Table className="min-w-[820px]">
            <THead>
              <tr>
                <TH>Drive</TH>
                <TH>Job role</TH>
                <TH className="text-right">Registered</TH>
                <TH className="text-right">Test done</TH>
                <TH className="text-right">Qualified</TH>
                <TH className="text-right">Not qualified</TH>
                <TH className="text-right">Result pending</TH>
              </tr>
            </THead>
            <TBody>
              {bdRows.slice(0, 6).map((row) => (
                <TR key={`${row.driveId}-${row.role}`}>
                  <TD className="font-medium text-slate-900">{row.drive}</TD>
                  <TD>{row.role}</TD>
                  {(
                    [
                      [row.registered, {}, "text-slate-900"],
                      [row.completed, { state: "COMPLETED" }, "text-slate-900"],
                      [row.qualified, { rec: "QUALIFIED" }, "text-emerald-700"],
                      [
                        row.notQualified,
                        { rec: "NOT_QUALIFIED" },
                        "text-red-700",
                      ],
                      [row.pending, { state: "PENDING" }, "text-amber-700"],
                    ] as const
                  ).map(([n, extra, tone], i) => (
                    <TD key={i} className="text-right tabular-nums">
                      {n > 0 ? (
                        <Link
                          href={cellHref(row, extra)}
                          className={`font-semibold underline-offset-2 hover:underline ${tone}`}
                        >
                          {n}
                        </Link>
                      ) : (
                        <span className="text-slate-300">0</span>
                      )}
                    </TD>
                  ))}
                </TR>
              ))}
            </TBody>
          </Table>
        )}
        {bdTotal > 6 && (
          <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50/60 px-5 py-3 text-sm">
            <span className="text-slate-500">
              Showing 6 of {bdTotal.toLocaleString("en-IN")} groups
            </span>
            <Link
              href="/console/reports"
              className="font-medium text-brand-700 hover:underline"
            >
              See all in Drive reports →
            </Link>
          </div>
        )}
      </Card>

      {pendingReview > 0 && can(user.role, "scores.review") && (
        <Link
          href="/console/review"
          className="mt-6 flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50 px-5 py-4 text-amber-900 hover:bg-amber-100"
        >
          <span className="flex items-center gap-2 font-medium">
            <ClipboardCheck className="h-5 w-5" aria-hidden /> {pendingReview}{" "}
            subjective answer(s) need human review
          </span>
          <span className="text-sm">Open review queue →</span>
        </Link>
      )}
    </>
  );
}
