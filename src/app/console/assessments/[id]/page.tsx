import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, CopyPlus, Eye, Lock, Plus, Rocket, Send, Trash2, Undo2, XCircle } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { ConfirmSubmitButton, SubmitButton } from "@/components/ui/submit-button";
import { validateForPublish } from "@/lib/assessment-validate";
import { titleCase } from "@/lib/utils";
import type { DifficultyT } from "@/lib/types";
import { AssessmentForm } from "../assessment-form";
import { SectionAiFill } from "./section-ai-fill";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { stripMarkdown } from "@/components/rich-text";
import { SectionForm } from "./section-form";
import {
  deleteSection,
  moveSection,
  newVersion,
  publishAssessment,
  removeFromPool,
  saveSection,
  setAssessmentStatus,
  updateAssessment,
} from "../actions";

export const metadata = { title: "Assessment" };

export default async function AssessmentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("assessments.manage");
  const { id } = await params;
  const a = await prisma.assessment.findUnique({
    where: { id },
    include: {
      jobRole: { select: { id: true, name: true } },
      sections: {
        orderBy: { order: "asc" },
        include: {
          pool: {
            orderBy: { addedAt: "asc" },
            include: { question: true },
          },
        },
      },
      drives: { select: { id: true, name: true, status: true } },
      _count: { select: { attempts: true } },
    },
  });
  if (!a) notFound();
  const roles = await prisma.jobRole.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });

  const editable = a.status === "DRAFT" || a.status === "REVIEW";
  const v = validateForPublish({
    jobRoleId: a.jobRoleId,
    durationMinutes: a.durationMinutes,
    passPercentage: a.passPercentage,
    conditionalPercentage: a.conditionalPercentage,
    sections: a.sections.map((s) => ({
      title: s.title,
      questionCount: s.questionCount,
      difficultyMix: s.difficultyMix as Partial<Record<DifficultyT, number>> | null,
      pool: s.pool.map((p) => p.question),
    })),
  });

  return (
    <>
      <PageHeader
        title={a.title}
        breadcrumb={<Link href="/console/assessments">Assessments</Link>}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {a.jobRole ? (
              <Link href={`/console/banks/${a.jobRole.id}`}><Badge tone="brand">Role: {a.jobRole.name}</Badge></Link>
            ) : (
              <Badge tone="red">No job role</Badge>
            )}
            <StatusBadge status={a.status} /> Version {a.version} · {v.totalQuestions} questions · {v.totalMarks} marks · {a.durationMinutes} min · {a._count.attempts} attempt(s)
          </span>
        }
        actions={
          <>
            <LinkButton href={`/console/assessments/${a.id}/preview`} variant="outline">
              <Eye className="h-4 w-4" /> Preview
            </LinkButton>
            {a.status === "DRAFT" && (
              <form action={setAssessmentStatus.bind(null, a.id, "REVIEW")}>
                <SubmitButton variant="outline"><Send className="h-4 w-4" /> Submit for review</SubmitButton>
              </form>
            )}
            {a.status === "REVIEW" && (
              <form action={setAssessmentStatus.bind(null, a.id, "DRAFT")}>
                <SubmitButton variant="outline"><Undo2 className="h-4 w-4" /> Back to draft</SubmitButton>
              </form>
            )}
            {editable && (
              <form action={publishAssessment.bind(null, a.id)}>
                <ConfirmSubmitButton
                  variant="success"
                  disabled={!v.ok}
                  message="Publish this assessment? It becomes read-only; further changes require a new version."
                >
                  <Rocket className="h-4 w-4" /> Publish
                </ConfirmSubmitButton>
              </form>
            )}
            {!editable && (
              <form action={newVersion.bind(null, a.id)}>
                <SubmitButton variant="outline"><CopyPlus className="h-4 w-4" /> New version</SubmitButton>
              </form>
            )}
            {(a.status === "PUBLISHED" || a.status === "ACTIVE") && (
              <form action={setAssessmentStatus.bind(null, a.id, "CLOSED")}>
                <ConfirmSubmitButton variant="ghost" message="Close this assessment? No new attempts can start.">
                  <Lock className="h-4 w-4" /> Close
                </ConfirmSubmitButton>
              </form>
            )}
          </>
        }
      />

      {/* Publish readiness */}
      <Card className="mb-6">
        <CardHeader
          title={v.ok ? "Ready to publish" : "Publish checklist"}
          description={editable ? "Checked live against the blueprint and question pools." : "This version is published and locked."}
          actions={v.ok ? <Badge tone="green"><CheckCircle2 className="h-3.5 w-3.5" /> All checks passed</Badge> : <Badge tone="red"><XCircle className="h-3.5 w-3.5" /> {v.errors.length} issue(s)</Badge>}
        />
        {(v.errors.length > 0 || v.warnings.length > 0) && (
          <CardBody className="space-y-1.5 text-sm">
            {v.errors.map((e, i) => (
              <p key={`e${i}`} className="flex gap-2 text-red-700"><XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {e}</p>
            ))}
            {v.warnings.map((w, i) => (
              <p key={`w${i}`} className="flex gap-2 text-amber-700"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> {w}</p>
            ))}
          </CardBody>
        )}
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          {a.sections.map((s, si) => {
            const mix = (s.difficultyMix ?? null) as Partial<Record<DifficultyT, number>> | null;
            const approvedQs = s.pool.filter((p) => p.question.status === "APPROVED").map((p) => p.question);
            const have = { EASY: 0, MEDIUM: 0, HARD: 0 } as Record<DifficultyT, number>;
            approvedQs.forEach((q) => (have[q.difficulty] += 1));
            const mixTotal = mix ? (mix.EASY ?? 0) + (mix.MEDIUM ?? 0) + (mix.HARD ?? 0) : 0;
            const need = {
              EASY: mixTotal ? Math.max(0, (mix?.EASY ?? 0) - have.EASY) : 0,
              MEDIUM: mixTotal ? Math.max(0, (mix?.MEDIUM ?? 0) - have.MEDIUM) : 0,
              HARD: mixTotal ? Math.max(0, (mix?.HARD ?? 0) - have.HARD) : 0,
              any: mixTotal ? 0 : Math.max(0, s.questionCount - approvedQs.length),
            };
            const ready = mixTotal ? need.EASY + need.MEDIUM + need.HARD === 0 : need.any === 0;
            const marksSet = [...new Set(approvedQs.map((q) => q.marks))];
            const bars = mixTotal
              ? (["EASY", "MEDIUM", "HARD"] as DifficultyT[]).filter((d) => (mix?.[d] ?? 0) > 0).map((d) => ({ label: titleCase(d), have: have[d], want: mix?.[d] ?? 0 }))
              : [{ label: "Approved", have: approvedQs.length, want: s.questionCount }];
            return (
              <Card key={s.id} id={`section-${s.id}`} className="scroll-mt-24 overflow-hidden">
                {/* Header */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-4">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">Section {si + 1}</p>
                    <h2 className="mt-0.5 text-lg font-semibold text-slate-900">{s.title}</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                      <Badge tone="slate">{s.questionCount} question(s) per candidate</Badge>
                      <Badge tone="slate">Pool: {approvedQs.length} approved / {s.pool.length} total</Badge>
                      {mixTotal > 0 && <Badge tone="brand">Mix E{mix?.EASY ?? 0} · M{mix?.MEDIUM ?? 0} · H{mix?.HARD ?? 0}</Badge>}
                      {s.minPercentage != null && <Badge tone="amber">Cut-off {s.minPercentage}%</Badge>}
                      {marksSet.length > 0 && <Badge tone="slate">{marksSet.join(" / ")} mark(s) each</Badge>}
                      {ready ? <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> Ready</Badge> : <Badge tone="red"><XCircle className="h-3 w-3" /> Needs questions</Badge>}
                    </div>
                  </div>
                  {editable && (
                    <div className="flex items-center gap-1">
                      <form action={moveSection.bind(null, a.id, s.id, -1)}>
                        <SubmitButton variant="ghost" size="icon" aria-label="Move up" disabled={si === 0}><ArrowUp className="h-4 w-4" /></SubmitButton>
                      </form>
                      <form action={moveSection.bind(null, a.id, s.id, 1)}>
                        <SubmitButton variant="ghost" size="icon" aria-label="Move down" disabled={si === a.sections.length - 1}><ArrowDown className="h-4 w-4" /></SubmitButton>
                      </form>
                      <form action={deleteSection.bind(null, a.id, s.id)}>
                        <ConfirmSubmitButton variant="ghost" size="icon" aria-label="Delete section" message={`Delete section "${s.title}"?`}><Trash2 className="h-4 w-4" /></ConfirmSubmitButton>
                      </form>
                    </div>
                  )}
                </div>

                <CardBody className="space-y-5">
                  {/* Readiness bars */}
                  <div className="grid gap-3 sm:grid-cols-3">
                    {bars.map((b) => {
                      const pctDone = b.want ? Math.min(100, (b.have / b.want) * 100) : 100;
                      return (
                        <div key={b.label} className="rounded-lg border border-slate-200 p-3">
                          <div className="flex items-baseline justify-between text-sm">
                            <span className="font-medium text-slate-700">{b.label}</span>
                            <span className={b.have >= b.want ? "font-semibold text-emerald-700" : "font-semibold text-red-600"}>{b.have} / {b.want}</span>
                          </div>
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                            <div className={b.have >= b.want ? "h-full bg-emerald-500" : "bg-gold-gradient h-full"} style={{ width: `${pctDone}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* AI fill */}
                  {editable && (
                    <SectionAiFill
                      sectionId={s.id}
                      sectionTitle={s.title}
                      need={need}
                      defaultMarks={marksSet[0] ?? 1}
                      roleName={a.jobRole?.name ?? null}
                    />
                  )}

                  {/* Pool table */}
                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">Question pool ({s.pool.length})</p>
                      {editable && (
                        <div className="flex gap-2">
                          <LinkButton href={`/console/questions/new${a.jobRoleId ? `?role=${a.jobRoleId}` : ""}`} size="sm" variant="outline">
                            <Plus className="h-4 w-4" /> Write a question
                          </LinkButton>
                          <LinkButton href={`/console/assessments/${a.id}/pool/${s.id}`} size="sm" variant="outline">
                            <Plus className="h-4 w-4" /> Add from bank
                          </LinkButton>
                        </div>
                      )}
                    </div>
                    {s.pool.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                        No questions yet. Use <b>Fill this section with AI</b> above or <b>Add from bank</b>.
                      </p>
                    ) : (
                      <div className="overflow-hidden rounded-lg border border-slate-200">
                        <Table className="min-w-[680px]">
                          <THead>
                            <tr>
                              <TH className="w-10 text-center">#</TH>
                              <TH>Question</TH>
                              <TH>Type</TH>
                              <TH>Difficulty</TH>
                              <TH className="text-right">Marks</TH>
                              <TH>Status</TH>
                              {editable && <TH className="w-12" />}
                            </tr>
                          </THead>
                          <TBody>
                            {s.pool.map(({ question: q }, qi) => (
                              <TR key={q.id}>
                                <TD className="text-center text-xs text-slate-500">{qi + 1}</TD>
                                <TD>
                                  <Link href={`/console/questions/${q.id}`} className="text-slate-900 hover:text-brand-700">{stripMarkdown(q.stem)}</Link>
                                  <p className="mt-0.5 text-xs text-slate-500">{q.topic}{q.source === "AI" ? " · AI" : ""}</p>
                                </TD>
                                <TD className="whitespace-nowrap text-xs">{titleCase(q.type)}</TD>
                                <TD>
                                  <Badge tone={q.difficulty === "EASY" ? "green" : q.difficulty === "HARD" ? "red" : "amber"}>{titleCase(q.difficulty)}</Badge>
                                </TD>
                                <TD className="text-right tabular-nums">{q.marks}</TD>
                                <TD><StatusBadge status={q.status} /></TD>
                                {editable && (
                                  <TD className="text-center">
                                    <form action={removeFromPool.bind(null, a.id, s.id, q.id)}>
                                      <SubmitButton variant="ghost" size="icon" aria-label="Remove from pool"><Trash2 className="h-4 w-4" /></SubmitButton>
                                    </form>
                                  </TD>
                                )}
                              </TR>
                            ))}
                          </TBody>
                        </Table>
                      </div>
                    )}
                  </div>

                  {/* Settings (collapsible) */}
                  <details className="group rounded-lg border border-slate-200" open={s.pool.length === 0 && editable}>
                    <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-slate-800">
                      Section settings (title, questions per candidate, weightage, cut-off, difficulty mix)
                      <span className="text-slate-400 transition group-open:rotate-180">⌄</span>
                    </summary>
                    <div className="border-t border-slate-200 p-4">
                      <SectionForm
                        action={saveSection.bind(null, a.id, s.id)}
                        readOnly={!editable}
                        values={{
                          title: s.title,
                          description: s.description ?? "",
                          questionCount: s.questionCount,
                          weightage: s.weightage,
                          minPercentage: s.minPercentage,
                          easy: mix?.EASY ?? 0,
                          medium: mix?.MEDIUM ?? 0,
                          hard: mix?.HARD ?? 0,
                        }}
                      />
                    </div>
                  </details>
                </CardBody>
              </Card>
            );
          })}

          {editable && (
            <Card>
              <CardHeader title="Add section" />
              <CardBody>
                <SectionForm action={saveSection.bind(null, a.id, null)} submitLabel="Add section" />
              </CardBody>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <AssessmentForm
            action={updateAssessment.bind(null, a.id)}
            readOnly={!editable}
            roles={roles}
            values={{
              jobRoleId: a.jobRoleId ?? "",
              title: a.title,
              description: a.description ?? "",
              instructions: a.instructions ?? "",
              durationMinutes: a.durationMinutes,
              passPercentage: a.passPercentage,
              conditionalPercentage: a.conditionalPercentage,
              negativeMarking: a.negativeMarking,
              useSectionWeightage: a.useSectionWeightage,
              shuffleQuestions: a.shuffleQuestions,
              shuffleOptions: a.shuffleOptions,
            }}
          />
          <Card>
            <CardHeader title="Used by drives" />
            <CardBody className="space-y-2 text-sm">
              {a.drives.length === 0 ? (
                <p className="text-slate-500">Not attached to any drive yet.</p>
              ) : (
                a.drives.map((d) => (
                  <Link key={d.id} href={`/console/drives/${d.id}`} className="flex items-center justify-between rounded-lg border border-slate-200 p-2 hover:bg-slate-50">
                    <span>{d.name}</span>
                    <StatusBadge status={d.status} />
                  </Link>
                ))
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
