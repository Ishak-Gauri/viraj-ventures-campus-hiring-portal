import Link from "next/link";
import { notFound } from "next/navigation";
import { Download, Flag, Trophy } from "lucide-react";
import { EmailReportButton } from "./email-report-button";
import { emailDriveReport } from "./actions";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { Card, CardBody, CardHeader, PageHeader, StatCard } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatDuration, pct, titleCase } from "@/lib/utils";

export const metadata = { title: "Drive report" };

const n = (v: bigint | number | null | undefined) => Number(v ?? 0);

export default async function DriveReport({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff("candidates.view");
  const { id } = await params;
  const drive = await prisma.drive.findUnique({ where: { id }, select: { id: true, name: true, code: true } });
  if (!drive) notFound();

  const [funnel, recs, decisions, buckets, colleges, sections, questions] = await Promise.all([
    prisma.$queryRaw<{ registered: bigint; started: bigint; completed: bigint; evaluated: bigint; auto: bigint; avg_time: number | null; avg_pct: number | null; median_pct: number | null }[]>`
      SELECT count(*) AS registered,
             count(*) FILTER (WHERE a.state <> 'REGISTERED') AS started,
             count(*) FILTER (WHERE a.state IN ('SUBMITTED','EVALUATING','EVALUATED')) AS completed,
             count(*) FILTER (WHERE a.state = 'EVALUATED') AS evaluated,
             count(*) FILTER (WHERE a."submitReason" IN ('TIMER_CLIENT','TIMER_SERVER')) AS auto,
             avg(a."timeTakenSec")::float AS avg_time,
             avg(a.percentage) FILTER (WHERE a.state = 'EVALUATED') AS avg_pct,
             percentile_cont(0.5) WITHIN GROUP (ORDER BY a.percentage) FILTER (WHERE a.state = 'EVALUATED') AS median_pct
      FROM "Candidate" c JOIN "Attempt" a ON a."candidateId" = c.id
      WHERE c."driveId" = ${id}`,
    prisma.attempt.groupBy({ by: ["recommendation"], where: { candidate: { driveId: id }, state: "EVALUATED" }, _count: { _all: true } }),
    prisma.attempt.groupBy({ by: ["hrDecision"], where: { candidate: { driveId: id } }, _count: { _all: true } }),
    prisma.$queryRaw<{ bucket: number; n: bigint }[]>`
      SELECT LEAST(width_bucket(a.percentage, 0, 100, 10), 10) AS bucket, count(*) AS n
      FROM "Attempt" a JOIN "Candidate" c ON c.id = a."candidateId"
      WHERE c."driveId" = ${id} AND a.state = 'EVALUATED' GROUP BY 1`,
    prisma.$queryRaw<{ college: string; registered: bigint; completed: bigint; avg_pct: number | null; qualified: bigint }[]>`
      SELECT c.college, count(*) AS registered,
             count(*) FILTER (WHERE a.state IN ('SUBMITTED','EVALUATING','EVALUATED')) AS completed,
             avg(a.percentage) FILTER (WHERE a.state = 'EVALUATED') AS avg_pct,
             count(*) FILTER (WHERE a.recommendation = 'QUALIFIED') AS qualified
      FROM "Candidate" c LEFT JOIN "Attempt" a ON a."candidateId" = c.id
      WHERE c."driveId" = ${id}
      GROUP BY c.college ORDER BY registered DESC LIMIT 100`,
    prisma.$queryRaw<{ title: string; n: bigint; avg_pct: number | null; failed: bigint }[]>`
      SELECT s->>'title' AS title, count(*) AS n, avg((s->>'percentage')::float) AS avg_pct,
             count(*) FILTER (WHERE (s->>'passed')::boolean = false) AS failed
      FROM "Attempt" a JOIN "Candidate" c ON c.id = a."candidateId",
           jsonb_array_elements(a."sectionScores") AS s
      WHERE c."driveId" = ${id} AND a.state = 'EVALUATED' AND a."sectionScores" IS NOT NULL
      GROUP BY 1 ORDER BY 1`,
    prisma.$queryRaw<{ question_id: string; stem: string; type: string; n: bigint; answered: bigint; full_marks: bigint; avg_score: number | null; marks: number }[]>`
      SELECT aq."questionId" AS question_id, min(aq.snapshot->>'stem') AS stem, min(aq.snapshot->>'type') AS type,
             count(*) AS n,
             count(*) FILTER (WHERE aq.status = 'ANSWERED') AS answered,
             count(*) FILTER (WHERE aq."finalScore" >= (aq.snapshot->>'marks')::float) AS full_marks,
             avg(aq."finalScore") AS avg_score,
             max((aq.snapshot->>'marks')::float) AS marks
      FROM "AttemptQuestion" aq
      JOIN "Attempt" a ON a.id = aq."attemptId"
      JOIN "Candidate" c ON c.id = a."candidateId"
      WHERE c."driveId" = ${id} AND a.state = 'EVALUATED'
      GROUP BY aq."questionId"
      ORDER BY count(*) DESC LIMIT 300`,
  ]);

  const f = funnel[0];
  const registered = n(f?.registered);
  const completed = n(f?.completed);
  const started = n(f?.started);
  const r = Object.fromEntries(recs.map((x) => [x.recommendation ?? "NONE", x._count._all])) as Record<string, number>;
  const d = Object.fromEntries(decisions.map((x) => [x.hrDecision, x._count._all])) as Record<string, number>;
  const dist = Array.from({ length: 10 }, (_, i) => n(buckets.find((b) => Number(b.bucket) === i + 1)?.n));
  const maxDist = Math.max(1, ...dist);

  const qStats = questions.map((q) => {
    const total = n(q.n);
    const correctRate = total ? n(q.full_marks) / total : 0;
    const answerRate = total ? n(q.answered) / total : 0;
    const flags: string[] = [];
    if (total >= 20 && q.type !== "SUBJECTIVE" && correctRate < 0.15) flags.push("Very low correct rate — check key/ambiguity");
    if (total >= 20 && correctRate > 0.95) flags.push("Too easy");
    if (total >= 20 && answerRate < 0.5) flags.push("Often skipped");
    return { ...q, total, correctRate, answerRate, flags };
  });

  return (
    <>
      <PageHeader
        title={`Report — ${drive.name}`}
        breadcrumb={<Link href="/console/reports">Drive reports</Link>}
        description="Aggregate figures only. Open candidate list for individual details."
        actions={
          <div className="flex flex-wrap items-start gap-2">
            <Link
              href={`/console/scoreboard?drive=${drive.id}`}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Trophy className="h-4 w-4" /> Scoreboard
            </Link>
            {can(user.role, "candidates.export") && <EmailReportButton action={emailDriveReport.bind(null, drive.id)} />}
            {can(user.role, "candidates.export") && (
              <a href={`/api/export/candidates/xlsx?drive=${drive.id}`} className="bg-gold-gradient inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-ink shadow-sm hover:brightness-105">
                <Download className="h-4 w-4" /> Download Excel
              </a>
            )}
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Registered" value={registered} hint={`${started} started`} />
        <StatCard label="Completed" value={completed} hint={registered ? `${((completed / registered) * 100).toFixed(1)}% completion · ${(((registered - completed) / registered) * 100).toFixed(1)}% dropout` : undefined} />
        <StatCard label="Average score" value={pct(f?.avg_pct)} hint={`Median ${pct(f?.median_pct)}`} />
        <StatCard label="Avg. time taken" value={formatDuration(f?.avg_time ? Math.round(f.avg_time) : null)} hint={`${n(f?.auto)} auto-submitted at time-out`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Score distribution" />
          <CardBody>
            <div className="flex h-44 items-end gap-1.5" role="img" aria-label="Histogram of scores">
              {dist.map((v, i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-1">
                  <span className="text-[10px] tabular-nums text-slate-500">{v || ""}</span>
                  <div className="w-full rounded-t bg-brand-500/80" style={{ height: `${(v / maxDist) * 100}%`, minHeight: v ? 4 : 0 }} />
                </div>
              ))}
            </div>
            <div className="mt-1 flex gap-1.5 text-[10px] text-slate-500">
              {dist.map((_, i) => <span key={i} className="flex-1 text-center">{i * 10}–{i * 10 + 10}</span>)}
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Outcomes" />
          <CardBody className="space-y-4 text-sm">
            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-slate-500">Recommendation</p>
              {["QUALIFIED", "CONDITIONALLY_SELECTED", "NOT_QUALIFIED", "PENDING_HR_REVIEW"].map((k) => (
                <p key={k} className="flex justify-between"><span>{titleCase(k)}</span><b className="tabular-nums">{r[k] ?? 0}</b></p>
              ))}
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold uppercase text-slate-500">HR decision</p>
              {["SELECTED", "CONDITIONALLY_SELECTED", "ON_HOLD", "REJECTED", "UNDECIDED"].map((k) => (
                <p key={k} className="flex justify-between"><span>{titleCase(k)}</span><b className="tabular-nums">{d[k] ?? 0}</b></p>
              ))}
            </div>
          </CardBody>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Section performance" />
          <Table className="min-w-0">
            <THead><tr><TH>Section</TH><TH className="text-right">Avg %</TH><TH className="text-right">Below cut-off</TH></tr></THead>
            <TBody>
              {sections.map((s) => (
                <TR key={s.title}>
                  <TD>{s.title}</TD>
                  <TD className="text-right tabular-nums">{pct(s.avg_pct)}</TD>
                  <TD className="text-right tabular-nums">{n(s.failed)} / {n(s.n)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
        <Card>
          <CardHeader title="College-wise" />
          <Table className="min-w-0">
            <THead><tr><TH>College</TH><TH className="text-right">Reg.</TH><TH className="text-right">Done</TH><TH className="text-right">Avg %</TH><TH className="text-right">Qualified</TH></tr></THead>
            <TBody>
              {colleges.map((c) => (
                <TR key={c.college}>
                  <TD className="text-sm">{c.college}</TD>
                  <TD className="text-right tabular-nums">{n(c.registered)}</TD>
                  <TD className="text-right tabular-nums">{n(c.completed)}</TD>
                  <TD className="text-right tabular-nums">{pct(c.avg_pct)}</TD>
                  <TD className="text-right tabular-nums">{n(c.qualified)}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader title="Question-level statistics" description="Full-marks rate per question across evaluated attempts. Flags need ≥ 20 responses." />
        <Table>
          <THead><tr><TH>Question</TH><TH>Type</TH><TH className="text-right">Responses</TH><TH className="text-right">Answered</TH><TH className="text-right">Full marks</TH><TH className="text-right">Avg score</TH><TH>Flags</TH></tr></THead>
          <TBody>
            {qStats.map((q) => (
              <TR key={q.question_id}>
                <TD className="max-w-md"><Link href={`/console/questions/${q.question_id}`} className="break-words text-sm hover:text-brand-700">{q.stem}</Link></TD>
                <TD className="text-xs">{titleCase(q.type)}</TD>
                <TD className="text-right tabular-nums">{q.total}</TD>
                <TD className="text-right tabular-nums">{(q.answerRate * 100).toFixed(0)}%</TD>
                <TD className="text-right tabular-nums">{(q.correctRate * 100).toFixed(0)}%</TD>
                <TD className="text-right tabular-nums">{q.avg_score != null ? q.avg_score.toFixed(2) : "—"} / {q.marks}</TD>
                <TD>{q.flags.map((fl) => <Badge key={fl} tone="amber" className="mb-1 mr-1"><Flag className="h-3 w-3" /> {fl}</Badge>)}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
