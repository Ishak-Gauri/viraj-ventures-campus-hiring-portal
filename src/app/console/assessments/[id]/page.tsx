import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, ArrowDown, ArrowUp, CheckCircle2, ChevronRight, CopyPlus, Eye, Lock, Plus, Rocket, Send, Settings2, Trash2, Undo2, XCircle } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { LinkButton } from "@/components/ui/button";
import { ConfirmSubmitButton, SubmitButton } from "@/components/ui/submit-button";
import { validateForPublish } from "@/lib/assessment-validate";
import { getSettings } from "@/lib/settings";
import { titleCase } from "@/lib/utils";
import type { DifficultyT } from "@/lib/types";
import { SectionAiFill } from "./section-ai-fill";
import { stripMarkdown } from "@/components/rich-text";
import { PoolList } from "./pool-list";
import { DismissibleNotes } from "@/components/dismissible-notes";
import { DismissibleCard } from "@/components/dismissible-card";
import { SectionForm } from "./section-form";
import {
  deleteSection,
  moveSection,
  newVersion,
  publishAssessment,
  saveSection,
  setAssessmentStatus,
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
      roles: { select: { id: true, title: true, drive: { select: { id: true, name: true, status: true } } } },
      _count: { select: { attempts: true } },
    },
  });
  if (!a) notFound();
  const appSettings = await getSettings();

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
            <LinkButton href={`/console/assessments/${a.id}/edit`} variant="outline">
              <Settings2 className="h-4 w-4" /> {editable ? "Edit test settings" : "View settings"}
            </LinkButton>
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
                  message="Publish this test? Students can take it once it is added to a drive. After publishing it is locked — to change it later you make a new version."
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

      {/* At a glance */}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ["Job role", a.jobRole?.name ?? "Not set"],
          ["Test time", `${a.durationMinutes} min`],
          ["Questions per candidate", `${v.totalQuestions} (${v.totalMarks} marks)`],
          ["Pass mark", `${a.passPercentage}%${a.conditionalPercentage != null ? ` · conditional ${a.conditionalPercentage}%` : ""}`],
          ["Candidates so far", String(a._count.attempts)],
        ].map(([k, val]) => (
          <div key={k} className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{k}</p>
            <p className="mt-1 break-words text-sm font-semibold text-slate-900">{val}</p>
          </div>
        ))}
      </div>

      {/* Publish readiness — plain-English checklist (can be closed once nothing must be fixed) */}
      {v.ok ? (
        <DismissibleCard
          storageKey={`ready-${a.id}`}
          signature={`${a.status}|${a.updatedAt.toISOString()}|${v.warnings.join("|")}`}
          collapsedText={editable ? "Ready to publish — all checks passed." : "This test is published."}
        >
      <Card className="mb-6 overflow-hidden pr-10">
        <CardHeader
          title={!editable ? "This test is published" : v.ok ? "Ready to publish" : "Before you can publish this test"}
          description={
            !editable
              ? "Students can take this version. It is locked — to change it, click “New version”."
              : v.ok
                ? "Everything is in place. Click “Publish”, then add this test to a drive (Recruitment drives → open a drive → Job roles)."
                : "Fix the points below. The list updates by itself as you add questions."
          }
          actions={
            v.ok ? (
              <Badge tone="green"><CheckCircle2 className="h-3.5 w-3.5" /> All checks passed</Badge>
            ) : (
              <Badge tone="red"><XCircle className="h-3.5 w-3.5" /> {v.errors.length} thing(s) to fix</Badge>
            )
          }
        />
        {editable && !v.ok && (
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
            <b className="text-slate-800">How to finish a test:</b> 1) Add sections (e.g. Aptitude, Technical) → 2) Put enough approved questions in each section →
            3) Click <b>Publish</b> → 4) Add the test to a drive so students can take it.
          </div>
        )}
        {(v.errors.length > 0 || v.warnings.length > 0) && (
          <CardBody className="space-y-4 text-sm">
            {v.errors.length > 0 && (
              <div>
                <p className="mb-2 font-semibold text-red-700">Must fix</p>
                <ol className="space-y-2">
                  {v.errors.map((e, i) => (
                    <li key={`e${i}`} className="flex gap-2.5 rounded-lg border border-red-200 bg-red-50/60 px-3 py-2 text-red-800">
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                      <span>{e}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {v.warnings.length > 0 && <DismissibleNotes notes={v.warnings} storageKey={a.id} />}
          </CardBody>
        )}
      </Card>
        </DismissibleCard>
      ) : (
      <Card className="mb-6 overflow-hidden">
        <CardHeader
          title={!editable ? "This test is published" : v.ok ? "Ready to publish" : "Before you can publish this test"}
          description={
            !editable
              ? "Students can take this version. It is locked — to change it, click “New version”."
              : v.ok
                ? "Everything is in place. Click “Publish”, then add this test to a drive (Recruitment drives → open a drive → Job roles)."
                : "Fix the points below. The list updates by itself as you add questions."
          }
          actions={
            v.ok ? (
              <Badge tone="green"><CheckCircle2 className="h-3.5 w-3.5" /> All checks passed</Badge>
            ) : (
              <Badge tone="red"><XCircle className="h-3.5 w-3.5" /> {v.errors.length} thing(s) to fix</Badge>
            )
          }
        />
        {editable && !v.ok && (
          <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
            <b className="text-slate-800">How to finish a test:</b> 1) Add sections (e.g. Aptitude, Technical) → 2) Put enough approved questions in each section →
            3) Click <b>Publish</b> → 4) Add the test to a drive so students can take it.
          </div>
        )}
        {(v.errors.length > 0 || v.warnings.length > 0) && (
          <CardBody className="space-y-4 text-sm">
            {v.errors.length > 0 && (
              <div>
                <p className="mb-2 font-semibold text-red-700">Must fix</p>
                <ol className="space-y-2">
                  {v.errors.map((e, i) => (
                    <li key={`e${i}`} className="flex gap-2.5 rounded-lg border border-red-200 bg-red-50/60 px-3 py-2 text-red-800">
                      <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                      <span>{e}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {v.warnings.length > 0 && <DismissibleNotes notes={v.warnings} storageKey={a.id} />}
          </CardBody>
        )}
      </Card>
      )}

      <div className="space-y-4">
        <div className="space-y-4">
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
              : [{ label: "Ready questions", have: approvedQs.length, want: s.questionCount }];
            return (
              <details key={s.id} id={`section-${s.id}`} open={!ready && editable} className="group scroll-mt-24 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                {/* Header */}
                <summary className="flex cursor-pointer list-none flex-wrap items-start justify-between gap-3 bg-slate-50/80 px-5 py-4 hover:bg-slate-100/70 [&::-webkit-details-marker]:hidden">
                  <div className="flex min-w-0 items-start gap-3">
                  <ChevronRight className="mt-5 h-5 w-5 shrink-0 text-slate-400 transition group-open:rotate-90" aria-hidden />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">Section {si + 1}</p>
                    <h2 className="mt-0.5 text-lg font-semibold text-slate-900">{s.title}</h2>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                      <Badge tone="slate">Each student gets {s.questionCount} question(s)</Badge>
                      <Badge tone="slate">{approvedQs.length} ready / {s.pool.length} added</Badge>
                      {mixTotal > 0 && <Badge tone="brand">Mix E{mix?.EASY ?? 0} · M{mix?.MEDIUM ?? 0} · H{mix?.HARD ?? 0}</Badge>}
                      {s.minPercentage != null && <Badge tone="amber">Cut-off {s.minPercentage}%</Badge>}
                      {marksSet.length > 0 && <Badge tone="slate">{marksSet.join(" / ")} mark(s) each</Badge>}
                      {ready ? <Badge tone="green"><CheckCircle2 className="h-3 w-3" /> Ready</Badge> : <Badge tone="red"><XCircle className="h-3 w-3" /> {s.questionCount - approvedQs.length > 0 ? `Needs ${s.questionCount - approvedQs.length} more question(s)` : "Needs questions"}</Badge>}
                    </div>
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
                </summary>

                <CardBody className="space-y-5 border-t border-slate-200">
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
                      defaultTemperature={appSettings.aiGenTemperature}
                    />
                  )}

                  {/* Pool table */}
                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">Questions in this section ({s.pool.length})</p>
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
                        No questions in this section yet. Use <b>Fill this section with AI</b> above to create them automatically, or <b>Add from bank</b> to pick existing ones.
                      </p>
                    ) : (
                      <PoolList
                        assessmentId={a.id}
                        sectionId={s.id}
                        editable={editable}
                        items={s.pool.map(({ question: q }) => ({
                          id: q.id,
                          text: stripMarkdown(q.stem),
                          topic: q.topic,
                          ai: q.source === "AI",
                          type: q.type,
                          difficulty: q.difficulty,
                          marks: q.marks,
                          status: q.status,
                        }))}
                      />
                    )}
                  </div>

                  {/* Settings (collapsible) */}
                  <details className="group rounded-lg border border-slate-200" open={s.pool.length === 0 && editable}>
                    <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 text-sm font-semibold text-slate-800">
                      Section settings (name, questions per student, cut-off, easy/medium/hard mix)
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
              </details>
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

        <Card>
          <CardHeader title="Where this test is used" description="Drives (common test) and drive job roles that give this test to candidates." />
          <CardBody className="grid gap-2 text-sm sm:grid-cols-2">
            {a.drives.length === 0 && a.roles.length === 0 ? (
              <p className="text-slate-500">Not attached to any drive yet. Add it to a drive from Recruitment drives → open a drive → Job roles.</p>
            ) : (
              <>
                {a.drives.map((d) => (
                  <Link key={d.id} href={`/console/drives/${d.id}`} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
                    <span className="min-w-0 break-words">{d.name} <span className="text-xs text-slate-500">· common test</span></span>
                    <StatusBadge status={d.status} />
                  </Link>
                ))}
                {a.roles.map((r) => (
                  <Link key={r.id} href={`/console/drives/${r.drive.id}`} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
                    <span className="min-w-0 break-words">{r.drive.name} <span className="text-xs text-slate-500">· role: {r.title}</span></span>
                    <StatusBadge status={r.drive.status} />
                  </Link>
                ))}
              </>
            )}
          </CardBody>
        </Card>
      </div>
    </>
  );
}
