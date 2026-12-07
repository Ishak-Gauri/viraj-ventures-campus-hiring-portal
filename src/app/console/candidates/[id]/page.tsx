import Link from "next/link";
import { experienceText } from "@/lib/experience-levels";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { formatDateTime, formatDuration, pct, titleCase } from "@/lib/utils";
import { ClipboardCheck, FileDown, FileText, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/confirm-button";
import type { SectionScore } from "@/lib/types";
import { addNote, deleteCandidate, setDecision } from "../actions";
import { DecisionForm, NoteForm } from "./hr-forms";

export const metadata = { title: "Candidate report" };

export default async function CandidateReport({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireStaff("candidates.view");
  const { id } = await params;
  const c = await prisma.candidate.findUnique({
    where: { id },
    include: {
      drive: { select: { id: true, name: true } },
      role: { select: { title: true } },
      attempt: {
        include: {
          assessment: { select: { title: true } },
          hrDecider: { select: { name: true } },
          notes: { orderBy: { createdAt: "desc" }, include: { author: { select: { name: true } } } },
          questions: {
            orderBy: { position: "asc" },
            select: { id: true, status: true, markedForReview: true, evalStatus: true, finalScore: true },
          },
        },
      },
    },
  });
  if (!c) notFound();
  const a = c.attempt;
  const sections = (a?.sectionScores as SectionScore[] | null) ?? [];
  const trace = (a?.scoreBreakdown as { reason?: string; formula?: string } | null) ?? null;
  const qs = a?.questions ?? [];
  const counts = {
    answered: qs.filter((q) => q.status === "ANSWERED").length,
    unanswered: qs.filter((q) => q.status !== "ANSWERED").length,
    marked: qs.filter((q) => q.markedForReview).length,
    needReview: qs.filter((q) => q.evalStatus === "NEEDS_REVIEW" || q.evalStatus === "AI_FAILED").length,
    correct: qs.filter((q) => (q.finalScore ?? 0) > 0).length,
  };
  const submitted = !!a && !["REGISTERED", "IN_PROGRESS"].includes(a.state);
  const canDecide = can(user.role, "candidates.decide");
  const canReview = can(user.role, "scores.review");
  const canDelete = can(user.role, "candidates.delete");
  const extra = (c.extra as Record<string, string> | null) ?? {};

  return (
    <>
      <PageHeader
        title={c.fullName}
        actions={
          <div className="flex flex-wrap items-center gap-2">
          {a && !["REGISTERED", "IN_PROGRESS"].includes(a.state) && (
            <Link
              href={`/console/candidates/${c.id}/sheet`}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              <FileText className="h-4 w-4" /> View answer sheet
            </Link>
          )}
          {a && !["REGISTERED", "IN_PROGRESS"].includes(a.state) ? (
            <a
              href={`/api/export/candidates/${c.id}/pdf`}
              className="bg-gold-gradient inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-ink shadow-sm hover:brightness-105"
            >
              <FileDown className="h-4 w-4" /> Download answer sheet (PDF)
            </a>
          ) : (
            <span className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500">PDF available after the test is submitted</span>
          )}
          {canDelete && (
            <form action={deleteCandidate.bind(null, c.id)}>
              <ConfirmButton
                message={`Permanently delete ${c.fullName} and their test answers? This cannot be undone.`}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-red-200 bg-white px-4 text-sm font-medium text-red-700 hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" /> Delete
              </ConfirmButton>
            </form>
          )}
          </div>
        }
        breadcrumb={<Link href={`/console/candidates?drive=${c.drive.id}`}>{c.drive.name}</Link>}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono font-semibold text-slate-800">ID {c.candidateCode ?? "—"}</span> · Roll {c.rollNumber} · <StatusBadge status={a?.state} />
            {a?.recommendation && <>Recommendation: <StatusBadge status={a.recommendation} /></>}
            HR: <StatusBadge status={a?.hrDecision ?? "UNDECIDED"} />
          </span>
        }
      />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          {/* Score summary */}
          <Card>
            <CardHeader title="Score summary" description={trace?.reason} />
            <CardBody className="py-4">
              {a?.percentage == null ? (
                <p className="text-sm text-slate-500">{a?.state === "EVALUATING" || a?.state === "SUBMITTED" ? "Evaluation in progress…" : "No evaluated attempt yet."}</p>
              ) : (
                <>
                  <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-5">
                    <Metric label="Total" value={`${a.totalScore} / ${a.maxScore}`} />
                    <Metric label="Percentage" value={pct(a.percentage)} tone="brand" />
                    <Metric label="Weighted %" value={pct(a.weightedPercentage)} />
                    <Metric label="Objective" value={String(a.objectiveScore ?? 0)} />
                    <Metric label="Subjective" value={String(a.subjectiveScore ?? 0)} />
                  </dl>
                  {sections.length > 0 && (
                    <div className="mt-4 space-y-2.5">
                      {sections.map((s) => (
                        <div key={s.sectionId}>
                          <div className="mb-1 flex justify-between text-sm">
                            <span className="font-medium text-slate-800">{s.title}</span>
                            <span className="tabular-nums text-slate-600">
                              {s.obtained}/{s.max} · {pct(s.percentage)}
                              {s.minPercentage != null && (
                                <Badge tone={s.passed ? "green" : "red"} className="ml-2">cut-off {s.minPercentage}%</Badge>
                              )}
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div className={s.passed ? "h-full bg-brand-600" : "h-full bg-red-500"} style={{ width: `${Math.min(100, s.percentage)}%` }} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  {trace?.formula && <p className="mt-3 text-xs text-slate-500">Calculation: {trace.formula}</p>}
                </>
              )}
            </CardBody>
          </Card>

          {/* Answers — summary only; the full paper is on the answer sheet page */}
          <Card>
            <CardHeader
              title="Answers"
              description="Short summary. The full paper with ticked answers is on the answer sheet."
              actions={
                submitted && (
                  <Link
                    href={`/console/candidates/${c.id}/sheet`}
                    className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <FileText className="h-4 w-4" /> Open answer sheet
                  </Link>
                )
              }
            />
            <CardBody className="py-4">
              {qs.length === 0 ? (
                <p className="text-sm text-slate-500">The candidate has not started the test yet.</p>
              ) : (
                <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  <Metric label="Questions" value={String(qs.length)} />
                  <Metric label="Answered" value={String(counts.answered)} tone="green" />
                  <Metric label="Not answered" value={String(counts.unanswered)} tone={counts.unanswered ? "red" : undefined} />
                  <Metric label="Got marks" value={String(counts.correct)} tone="brand" />
                </dl>
              )}
              {counts.needReview > 0 && canReview && (
                <Link
                  href="/console/review"
                  className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 hover:bg-amber-100"
                >
                  <ClipboardCheck className="h-4 w-4" aria-hidden /> {counts.needReview} written answer(s) need a human check — open the Review queue →
                </Link>
              )}
            </CardBody>
          </Card>

          {/* Profile + attempt side by side */}
          <div className="grid gap-5 2xl:grid-cols-2">
            <Card>
              <CardHeader title="Profile" />
              <CardBody className="py-4">
                <dl className="space-y-2 text-sm">
                  <Row k="Candidate ID" v={c.candidateCode ?? "—"} />
                  <Row k="Roll number" v={c.rollNumber} />
                  {c.role && <Row k="Job role" v={c.role.title} />}
                  <Row k="Email" v={c.email} />
                  <Row k="Mobile" v={c.mobile} />
                  <Row k="College" v={c.college} />
                  <Row k="Course" v={`${c.course}${c.specialization ? ` — ${c.specialization}` : ""}`} />
                  <Row k="Graduation" v={String(c.graduationYear)} />
                  <Row k="Experience" v={experienceText(c.experienceYears)} />
                  {Object.entries(extra).map(([k, v]) => <Row key={k} k={titleCase(k)} v={v} />)}
                  <Row k="Registered" v={formatDateTime(c.createdAt)} />
                </dl>
              </CardBody>
            </Card>
            {a && (
              <Card>
                <CardHeader title="Test attempt" />
                <CardBody className="py-4">
                  <dl className="space-y-2 text-sm">
                    <Row k="Test" v={`${a.assessment.title} (v${a.assessmentVersion})`} />
                    <Row k="Started" v={formatDateTime(a.startedAt)} />
                    <Row k="Submitted" v={formatDateTime(a.submittedAt)} />
                    <Row k="Time taken" v={formatDuration(a.timeTakenSec)} />
                    <Row k="Submitted by" v={a.submitReason ? titleCase(a.submitReason) : "—"} />
                    <Row k="Tab switches" v={String(a.tabSwitchCount)} />
                    <Row k="Evaluated" v={formatDateTime(a.evaluatedAt)} />
                  </dl>
                </CardBody>
              </Card>
            )}
          </div>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Final HR decision" description="AI and rule-based results are recommendations only." />
            <CardBody>
              {a ? (
                <>
                  <DecisionForm action={setDecision.bind(null, a.id, c.id)} current={a.hrDecision} disabled={!canDecide} />
                  {a.hrDecisionAt && (
                    <p className="mt-3 text-xs text-slate-500">
                      Last set by {a.hrDecider?.name ?? "—"} on {formatDateTime(a.hrDecisionAt)}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-sm text-slate-500">No attempt.</p>
              )}
            </CardBody>
          </Card>

          {a && (
            <Card>
              <CardHeader title="Notes" />
              <CardBody className="space-y-3">
                <NoteForm action={addNote.bind(null, a.id, c.id)} />
                {a.notes.map((n) => (
                  <div key={n.id} className="rounded-lg bg-slate-50 p-3 text-sm">
                    <p className="whitespace-pre-wrap text-slate-800">{n.body}</p>
                    <p className="mt-1 text-xs text-slate-500">{n.author.name} · {formatDateTime(n.createdAt)}</p>
                  </div>
                ))}
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}

function Metric({ label, value, tone }: { label: string; value: string; tone?: "brand" | "green" | "red" }) {
  const color = tone === "brand" ? "text-brand-800" : tone === "green" ? "text-emerald-700" : tone === "red" ? "text-red-600" : "text-slate-900";
  return (
    <div className="min-w-0 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2.5">
      <dt className="truncate text-xs font-medium text-slate-500" title={label}>{label}</dt>
      <dd className={`mt-0.5 text-lg font-semibold tabular-nums ${color}`}>{value}</dd>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-4 border-b border-slate-100 pb-1.5 last:border-0">
      <dt className="shrink-0 text-slate-500">{k}</dt>
      <dd className="min-w-0 break-words text-right font-medium text-slate-800">{v}</dd>
    </div>
  );
}
