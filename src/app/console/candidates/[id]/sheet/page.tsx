import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Check, FileDown, X } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { RichText } from "@/components/rich-text";
import { PrintButton } from "@/components/print-button";
import { cn, formatDateTime, formatDuration, pct, titleCase } from "@/lib/utils";
import type { QuestionSnapshot, SectionScore } from "@/lib/types";

export const metadata = { title: "Answer sheet" };
const LETTERS = "ABCDEFGH";
const n = (v: number | null | undefined) => (v == null ? "—" : String(Math.round(v * 100) / 100));

/** Exam-paper view of a submitted test: every question with the candidate's ticked options. */
export default async function AnswerSheet({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("candidates.view");
  const { id } = await params;
  const [c, settings] = await Promise.all([
    prisma.candidate.findUnique({
      where: { id },
      include: {
        drive: { select: { name: true } },
        role: { select: { title: true } },
        attempt: {
          include: {
            assessment: { select: { title: true } },
            questions: { orderBy: { position: "asc" }, include: { reviews: { orderBy: { createdAt: "desc" }, take: 1 } } },
          },
        },
      },
    }),
    getSettings(),
  ]);
  if (!c) notFound();
  const a = c.attempt;
  const submitted = !!a && !["REGISTERED", "IN_PROGRESS"].includes(a.state);
  const sections = (a?.sectionScores as SectionScore[] | null) ?? [];
  const qs = a?.questions ?? [];
  const answered = qs.filter((q) => q.status === "ANSWERED").length;

  // group by section, keeping paper order
  const groups: { title: string; items: typeof qs }[] = [];
  for (const q of qs) {
    const s = q.snapshot as unknown as QuestionSnapshot;
    const g = groups[groups.length - 1];
    if (g && g.title === s.sectionTitle) g.items.push(q);
    else groups.push({ title: s.sectionTitle, items: [q] });
  }

  return (
    <div className="mx-auto max-w-4xl">
      {/* toolbar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/console/candidates/${c.id}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-brand-700">
          <ArrowLeft className="h-4 w-4" /> Back to candidate report
        </Link>
        {submitted && (
          <div className="flex flex-wrap gap-2">
            <PrintButton className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50" />
            <a href={`/api/export/candidates/${c.id}/pdf`} className="bg-gold-gradient inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-ink shadow-sm hover:brightness-105">
              <FileDown className="h-4 w-4" /> Download PDF
            </a>
          </div>
        )}
      </div>

      <article className="rounded-xl border border-slate-300 bg-white shadow-sm print:rounded-none print:border-0 print:shadow-none">
        {/* paper header */}
        <header className="border-b-2 border-ink px-5 pb-4 pt-6 text-center sm:px-10">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-brand-700">{settings.companyName}</p>
          <h1 className="mt-1 text-xl font-bold text-ink sm:text-2xl">{a?.assessment.title ?? "Assessment"}</h1>
          <p className="mt-0.5 text-sm text-slate-600">{c.drive.name}{c.role ? ` · ${c.role.title}` : ""} · Candidate answer sheet</p>
        </header>

        {/* candidate block */}
        <section className="grid border-b border-slate-300 text-sm sm:grid-cols-2">
          {[
            ["Candidate", c.fullName],
            ["Candidate ID", c.candidateCode ?? "—"],
            ["Roll number", c.rollNumber],
            ["Email", c.email],
            ["College", c.college],
            ["Course", c.course],
            ["Submitted", a?.submittedAt ? formatDateTime(a.submittedAt) : "—"],
            ["Time taken", a?.startedAt && a?.submittedAt ? formatDuration((a.submittedAt.getTime() - a.startedAt.getTime()) / 1000) : "—"],
          ].map(([k, v]) => (
            <div key={k} className="flex border-b border-slate-200 sm:odd:border-r">
              <span className="w-32 shrink-0 bg-slate-50 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{k}</span>
              <span className="min-w-0 break-words px-3 py-2 font-medium text-slate-900">{v}</span>
            </div>
          ))}
        </section>

        {!submitted ? (
          <p className="p-10 text-center text-sm text-slate-500">The answer sheet is available once the candidate submits the test.</p>
        ) : (
          <>
            {/* result strip */}
            <section className="grid grid-cols-2 border-b border-slate-300 text-center sm:grid-cols-4">
              {[
                ["Score", `${n(a!.totalScore)} / ${n(a!.maxScore)}`],
                ["Percentage", a!.percentage != null ? pct(a!.percentage) : "—"],
                ["Answered", `${answered} / ${qs.length}`],
                ["Result", titleCase(a!.recommendation ?? a!.state)],
              ].map(([k, v]) => (
                <div key={k} className="border-r border-slate-200 px-3 py-3 last:border-r-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{k}</p>
                  <p className="mt-0.5 text-lg font-bold tabular-nums text-ink">{v}</p>
                </div>
              ))}
            </section>
            {sections.length > 0 && (
              <section className="scroll-x border-b border-slate-300 px-5 py-3 sm:px-10">
                <table className="w-full min-w-[420px] border-collapse text-sm">
                  <thead>
                    <tr className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
                      <th className="border border-slate-200 px-2 py-1.5">Section</th>
                      <th className="border border-slate-200 px-2 py-1.5 text-right">Marks</th>
                      <th className="border border-slate-200 px-2 py-1.5 text-right">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sections.map((s) => (
                      <tr key={s.sectionId}>
                        <td className="border border-slate-200 px-2 py-1.5">{s.title}</td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">{n(s.obtained)} / {n(s.max)}</td>
                        <td className="border border-slate-200 px-2 py-1.5 text-right tabular-nums">{pct(s.percentage)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {/* legend */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-b border-slate-200 bg-slate-50 px-5 py-2 text-xs text-slate-600 sm:px-10">
              <span className="inline-flex items-center gap-1.5"><Box ticked tone="ok" /> Ticked &amp; correct</span>
              <span className="inline-flex items-center gap-1.5"><Box ticked tone="bad" /> Ticked &amp; wrong</span>
              <span className="inline-flex items-center gap-1.5"><Box tone="key" /> Correct answer (not ticked)</span>
              <span className="inline-flex items-center gap-1.5"><Box /> Not ticked</span>
            </div>

            {/* questions */}
            <div className="px-5 py-6 sm:px-10">
              {groups.map((g) => (
                <section key={g.title} className="mb-8 last:mb-0">
                  <h2 className="mb-4 border-b border-slate-300 pb-1 text-sm font-bold uppercase tracking-wide text-brand-800">{g.title}</h2>
                  <ol className="space-y-6">
                    {g.items.map((q) => {
                      const s = q.snapshot as unknown as QuestionSnapshot;
                      const order = q.optionOrder.length ? q.optionOrder : s.options.map((o) => o.id);
                      const byId = new Map(s.options.map((o) => [o.id, o]));
                      const didAnswer = q.answerOptionIds.length > 0 || !!q.answerText?.trim();
                      const score = q.finalScore ?? 0;
                      const verdict = !didAnswer ? "Not answered" : s.type === "SUBJECTIVE" ? "Evaluated" : score > 0 ? "Correct" : "Wrong";
                      return (
                        <li key={q.id} className="break-inside-avoid">
                          <div className="flex items-start gap-3">
                            <span className="shrink-0 font-bold text-ink">Q{q.position}.</span>
                            <div className="min-w-0 flex-1">
                              <div className="text-[15px] leading-relaxed text-slate-900"><RichText text={s.stem} /></div>
                              <p className="mt-1 text-xs text-slate-500">
                                {titleCase(s.type)} · {s.marks} mark{s.marks === 1 ? "" : "s"}
                                {s.negativeMarks && s.type !== "SUBJECTIVE" ? ` · −${s.negativeMarks} if wrong` : ""}
                              </p>
                            </div>
                            <span
                              className={cn(
                                "shrink-0 rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums",
                                verdict === "Correct" ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                                  : verdict === "Wrong" ? "border-red-300 bg-red-50 text-red-700"
                                  : "border-slate-300 bg-slate-50 text-slate-600",
                              )}
                            >
                              {n(q.finalScore)}/{s.marks}
                            </span>
                          </div>

                          {s.type !== "SUBJECTIVE" ? (
                            <ul className="mt-3 space-y-1.5 pl-8">
                              {order.map((oid, i) => {
                                const o = byId.get(oid);
                                if (!o) return null;
                                const ticked = q.answerOptionIds.includes(oid);
                                const correct = s.correctOptionIds.includes(oid);
                                const tone = ticked ? (correct ? "ok" : "bad") : correct ? "key" : undefined;
                                return (
                                  <li
                                    key={oid}
                                    className={cn(
                                      "flex items-start gap-3 rounded-md border px-3 py-2 text-sm",
                                      tone === "ok" && "border-emerald-300 bg-emerald-50/70",
                                      tone === "bad" && "border-red-300 bg-red-50/70",
                                      tone === "key" && "border-dashed border-emerald-400",
                                      !tone && "border-slate-200",
                                    )}
                                  >
                                    <Box ticked={ticked} tone={tone} round={s.type !== "MULTIPLE_CHOICE"} />
                                    <span className="w-5 shrink-0 font-semibold text-slate-600">{LETTERS[i]}.</span>
                                    <span className="min-w-0 flex-1 break-words text-slate-900"><RichText text={o.text} /></span>
                                    {correct && <span className="shrink-0 text-[11px] font-semibold uppercase text-emerald-700">Key</span>}
                                  </li>
                                );
                              })}
                            </ul>
                          ) : (
                            <div className="mt-3 space-y-2 pl-8">
                              <div className="min-h-[72px] rounded-md border border-slate-300 bg-[repeating-linear-gradient(white,white_27px,#e2e8f0_28px)] px-3 py-1.5 text-sm leading-7 text-slate-900">
                                {q.answerText?.trim() ? <span className="whitespace-pre-wrap break-words">{q.answerText}</span> : <span className="italic text-slate-400">Not answered</span>}
                              </div>
                              {s.expectedAnswer && (
                                <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                                  <b>Expected:</b> <span className="whitespace-pre-wrap">{s.expectedAnswer}</span>
                                </p>
                              )}
                              {q.aiRationale && <p className="text-xs text-slate-500"><b>Evaluation note:</b> {q.aiRationale}</p>}
                            </div>
                          )}
                          <p className={cn("mt-2 pl-8 text-xs font-semibold", verdict === "Correct" ? "text-emerald-700" : verdict === "Wrong" ? "text-red-700" : "text-slate-500")}>
                            {verdict}
                            {q.reviews[0] ? ` · reviewed: ${q.reviews[0].reason}` : ""}
                          </p>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ))}
            </div>
            <footer className="border-t border-slate-300 px-5 py-3 text-center text-[11px] text-slate-500 sm:px-10">
              {settings.companyName} · Confidential · Generated {formatDateTime(new Date())}
            </footer>
          </>
        )}
      </article>
    </div>
  );
}

function Box({ ticked, tone, round }: { ticked?: boolean; tone?: "ok" | "bad" | "key"; round?: boolean }) {
  return (
    <span
      aria-label={ticked ? "ticked" : "not ticked"}
      className={cn(
        "mt-0.5 grid h-[18px] w-[18px] shrink-0 place-items-center border-2",
        round ? "rounded-full" : "rounded-[3px]",
        tone === "ok" && "border-emerald-600 bg-emerald-600 text-white",
        tone === "bad" && "border-red-600 bg-red-600 text-white",
        tone === "key" && "border-emerald-500 bg-white text-emerald-600",
        !tone && "border-slate-400 bg-white",
      )}
    >
      {ticked && tone === "bad" ? <X className="h-3 w-3" strokeWidth={3.5} /> : ticked ? <Check className="h-3 w-3" strokeWidth={3.5} /> : null}
    </span>
  );
}
