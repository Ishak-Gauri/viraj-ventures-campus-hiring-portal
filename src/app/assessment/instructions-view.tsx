import { redirect } from "next/navigation";
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Clock,
  FileText,
  Layers,
  ListChecks,
  MonitorSmartphone,
  Save,
  Send,
  ShieldCheck,
  Timer,
  Wifi,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getCandidateSession } from "@/lib/candidate-session";
import { PublicShell, PUBLIC_CONTAINER } from "@/components/public-shell";
import { ProctorNotice } from "@/components/proctor-notice";
import { LinkButton } from "@/components/ui/button";
import { StartPanel } from "./start-panel";
import type { CandidatePaths } from "@/lib/candidate-urls";
import { tabRuleText } from "@/lib/proctoring";
import { proctorRuleForAttempt } from "@/lib/proctor-rule";

const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: "Single choice",
  MULTIPLE_CHOICE: "Multiple choice (one or more correct)",
  TRUE_FALSE: "True / False",
  SUBJECTIVE: "Written answer",
};

const CARD =
  "overflow-hidden rounded-2xl border border-[#e6d9bf] bg-[#fffcf6] shadow-[0_1px_2px_rgba(95,77,49,0.06),0_16px_40px_-28px_rgba(95,77,49,0.35)]";

/**
 * One numbered instruction row inside the instructions table.
 * `important` adds a gold marker and an "Important" tag — calm, no blinking.
 */
function Rule({
  n,
  icon: Icon,
  title,
  children,
  important = false,
}: {
  n: number;
  icon: typeof Clock;
  title: string;
  children: React.ReactNode;
  important?: boolean;
}) {
  return (
    <li className={`relative grid grid-cols-[3.5rem_minmax(0,1fr)] ${important ? "bg-brand-50/70" : ""}`}>
      {important && <span aria-hidden className="bg-gold-gradient absolute inset-y-0 left-0 w-1" />}
      <span className="flex justify-center border-r border-[#efe5d1] pt-4">
        <span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-xs font-semibold tabular-nums text-brand-300">{n}</span>
      </span>
      <div className="min-w-0 px-5 py-4">
        <p className="flex flex-wrap items-center gap-2 text-[15px] font-semibold text-ink">
          <Icon className="h-4 w-4 shrink-0 text-brand-700" aria-hidden />
          {title}
          {important && (
            <span className="rounded-full border border-brand-300 bg-[#fffcf6] px-2 py-0.5 text-[11px] font-semibold text-brand-800">Important</span>
          )}
        </p>
        <div className="mt-1 text-sm leading-relaxed text-stone-600 [&_b]:font-semibold [&_b]:text-ink">{children}</div>
      </div>
    </li>
  );
}

/** A titled group of rules: champagne heading row, then the numbered rows. */
function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="border-y border-[#e6d9bf] bg-[#f8f1e3] px-5 py-2.5 text-sm font-semibold text-stone-700">{label}</h3>
      <ol className="divide-y divide-[#efe5d1]">{children}</ol>
    </section>
  );
}

/** Instructions + start screen. Rendered at /assessment/{role}/{candidateId}. */
export async function InstructionsView({ paths }: { paths: CandidatePaths }) {
  const session = await getCandidateSession();
  if (!session) redirect("/");

  const attempt = await prisma.attempt.findUnique({
    where: { id: session.aid },
    select: {
      state: true,
      sessionNonce: true,
      candidate: {
        select: {
          fullName: true,
          rollNumber: true,
          candidateCode: true,
          drive: { select: { name: true, code: true } },
          role: { select: { title: true } },
        },
      },
      assessment: {
        select: {
          title: true,
          instructions: true,
          durationMinutes: true,
          negativeMarking: true,
          publishedSnapshot: true,
        },
      },
    },
  });
  if (!attempt) redirect("/");
  if (attempt.sessionNonce !== session.nonce)
    return <SessionReplaced code={attempt.candidate.drive.code} />;
  if (attempt.state === "IN_PROGRESS") redirect(paths.take);
  if (attempt.state !== "REGISTERED") redirect(paths.submitted);

  const a = attempt.assessment;
  const c = attempt.candidate;
  const tabRule = tabRuleText(await proctorRuleForAttempt(session.aid));
  const snap = (a.publishedSnapshot ?? {}) as {
    totalQuestions?: number;
    totalMarks?: number;
    questionTypes?: string[];
    sections?: { title: string; questionCount: number }[];
  };
  const sections = snap.sections ?? [];

  const stats = [
    { icon: Clock, label: "Duration", value: `${a.durationMinutes} min` },
    { icon: ListChecks, label: "Questions", value: snap.totalQuestions ?? "—" },
    { icon: FileText, label: "Max marks", value: snap.totalMarks ?? "—" },
    { icon: Layers, label: "Sections", value: sections.length || "—" },
  ];

  let n = 0;
  const next = () => ++n;

  return (
    <PublicShell
      dark
      right={
        <span className="text-right text-sm leading-tight">
          <span className="block font-medium text-white">{c.fullName}</span>
          <span className="block text-xs text-slate-400">
            {c.rollNumber}
            {c.candidateCode ? ` · ID ${c.candidateCode}` : ""}
          </span>
        </span>
      }
    >
      {/* Hero band: same black & gold header as the drive page */}
      <section className="border-b border-brand-300/30 bg-ink bg-[radial-gradient(55%_90%_at_90%_0%,rgba(227,205,166,0.10),transparent_70%)] text-white">
        <div className={`${PUBLIC_CONTAINER} pb-10 pt-8 sm:pb-12 sm:pt-10`}>
          <p className="text-sm text-slate-400">
            {c.drive.name}
            {c.role && (
              <>
                <span className="mx-2 text-slate-600" aria-hidden>/</span>
                <span className="text-slate-200">{c.role.title}</span>
              </>
            )}
          </p>
          <div className="mt-4 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0 max-w-3xl">
              <h1 className="text-3xl font-semibold tracking-[-0.025em] sm:text-[2.75rem] sm:leading-[1.1]">{a.title}</h1>
              <p className="mt-4 text-base leading-relaxed text-slate-400 sm:text-lg">
                Welcome, {c.fullName.split(" ")[0]}. Read the instructions below before you begin — the timer starts the moment you click{" "}
                <b className="font-semibold text-white">Start assessment</b>.
              </p>
            </div>
            {c.candidateCode && (
              <div className="shrink-0 rounded-xl border border-brand-300/30 bg-brand-300/[0.06] px-4 py-3">
                <p className="flex items-center gap-1.5 text-xs text-slate-400">
                  <BadgeCheck className="h-3.5 w-3.5 text-brand-300" aria-hidden /> Your Candidate ID
                </p>
                <p className="mt-1 font-mono text-lg font-semibold tracking-[0.12em] text-brand-200">{c.candidateCode}</p>
                <p className="mt-0.5 text-xs text-slate-500">Quote it when you contact the recruitment team</p>
              </div>
            )}
          </div>

          <dl className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-4">
            {stats.map((s) => (
              <div key={s.label} className="min-w-0 bg-[#121213] px-5 py-4">
                <dt className="flex items-center gap-2 text-sm text-slate-400">
                  <s.icon className="h-4 w-4 text-brand-300" aria-hidden /> {s.label}
                </dt>
                <dd className="mt-1.5 text-2xl font-semibold tabular-nums text-white">{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className={`${PUBLIC_CONTAINER} grid gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-10 lg:py-12`}>
        {/* Instructions */}
        <div className="min-w-0 space-y-6">
          {a.instructions && (
            <section aria-labelledby="special-title" className={`${CARD} relative`}>
              <span aria-hidden className="bg-gold-gradient absolute inset-y-0 left-0 w-1" />
              <div className="px-6 py-5">
                <h2 id="special-title" className="flex items-center gap-2 text-base font-semibold text-ink">
                  <AlertTriangle className="h-4 w-4 text-brand-700" aria-hidden /> Instructions from the recruitment team
                </h2>
                <div className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-stone-700">{a.instructions}</div>
              </div>
            </section>
          )}

          <section aria-labelledby="rules-title" className={CARD}>
            <div className="flex flex-wrap items-end justify-between gap-2 px-6 py-5">
              <div>
                <h2 id="rules-title" className="text-lg font-semibold tracking-tight text-ink">Instructions</h2>
                <p className="mt-1 text-sm text-stone-600">Read every point. Rows marked Important affect your result.</p>
              </div>
            </div>

            <Group label="How the test works">
              <Rule n={next()} icon={Timer} title="Server-controlled timer" important>
                The timer starts only when you click <b>Start assessment</b>.{" "}
                <b>It keeps running if you close the browser or lose your connection</b> — it never pauses.
              </Rule>
              <Rule n={next()} icon={Save} title="Answers save automatically">
                Every answer is saved as you go. If the internet drops, keep the page open — your answers are kept on this device and sync when it returns.
              </Rule>
              <Rule n={next()} icon={CheckCircle2} title="Move freely between questions">
                Use <b>Next</b>, <b>Previous</b> or the question palette. Use <b>Mark for review</b> to come back to a question later.
              </Rule>
            </Group>

            <Group label="Scoring">
              {snap.questionTypes?.length ? (
                <Rule n={next()} icon={FileText} title="Question types">
                  {snap.questionTypes.map((t) => TYPE_LABEL[t] ?? t).join(" · ")}
                </Rule>
              ) : null}
              <Rule
                n={next()}
                icon={AlertTriangle}
                title={a.negativeMarking ? "Negative marking applies" : "No negative marking"}
                important={a.negativeMarking}
              >
                {a.negativeMarking ? (
                  <>
                    <b>A wrong objective answer deducts the marks shown on the question.</b> Unanswered questions score zero — skip if you are unsure.
                  </>
                ) : (
                  "Wrong answers do not cost marks. Unanswered questions score zero, so attempt every question."
                )}
              </Rule>
            </Group>

            <Group label="Rules and integrity">
              <Rule n={next()} icon={Send} title="Automatic submission" important>
                When time runs out, your saved answers are submitted automatically. <b>After submission, answers cannot be changed.</b>
              </Rule>
              <Rule n={next()} icon={ShieldCheck} title="Work on your own">
                No outside help, other people or other devices. Only one session is allowed — opening the test elsewhere ends this one.
              </Rule>
            </Group>

            {tabRule && (
              <div className="border-t border-[#e6d9bf] p-4 sm:p-5">
                <ProctorNotice text={tabRule} />
              </div>
            )}
          </section>
        </div>

        {/* Right column: start first, then the test outline */}
        <aside className="min-w-0 space-y-6 lg:sticky lg:top-24 lg:self-start">
          <StartPanel paths={paths} />

          {sections.length > 0 && (
            <section aria-labelledby="structure-title" className={CARD}>
              <h2 id="structure-title" className="px-5 py-4 text-base font-semibold tracking-tight text-ink">Test structure</h2>
              <table className="w-full text-sm">
                <thead>
                  <tr className="divide-x divide-white/10 bg-ink text-xs font-semibold text-brand-300">
                    <th scope="col" className="w-12 px-3 py-2.5 text-center font-semibold">#</th>
                    <th scope="col" className="px-4 py-2.5 text-left font-semibold">Section</th>
                    <th scope="col" className="w-24 px-4 py-2.5 text-right font-semibold">Questions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efe5d1]">
                  {sections.map((s, i) => (
                    <tr key={i} className="divide-x divide-[#efe5d1]">
                      <td className="px-3 py-3 text-center tabular-nums text-stone-500">{i + 1}</td>
                      <td className="px-4 py-3 font-medium text-ink">{s.title}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-brand-800">{s.questionCount}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="divide-x divide-[#efe5d1] border-t border-[#e6d9bf] bg-[#f8f1e3]">
                    <td className="px-3 py-2.5" />
                    <td className="px-4 py-2.5 font-semibold text-stone-700">Total</td>
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums text-ink">{snap.totalQuestions ?? sections.reduce((t, s) => t + s.questionCount, 0)}</td>
                  </tr>
                </tfoot>
              </table>
            </section>
          )}

          <section aria-labelledby="ready-title" className={CARD}>
            <h2 id="ready-title" className="border-b border-[#e6d9bf] px-5 py-4 text-base font-semibold tracking-tight text-ink">Before you start</h2>
            <ul className="divide-y divide-[#efe5d1] text-sm text-stone-700">
              {[
                { icon: MonitorSmartphone, text: "Laptop or desktop with Chrome, Edge, Firefox or Safari" },
                { icon: Wifi, text: "Stable internet connection" },
                { icon: Clock, text: `${a.durationMinutes} free minutes without interruption` },
              ].map((x) => (
                <li key={x.text} className="grid grid-cols-[3rem_minmax(0,1fr)]">
                  <span className="grid place-items-center border-r border-[#efe5d1]">
                    <x.icon className="h-4 w-4 text-brand-700" aria-hidden />
                  </span>
                  <span className="px-4 py-3 leading-relaxed">{x.text}</span>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </PublicShell>
  );
}

function SessionReplaced({ code }: { code: string }) {
  return (
    <PublicShell dark>
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <AlertTriangle
          className="mx-auto h-10 w-10 text-amber-500"
          aria-hidden
        />
        <h1 className="mt-4 text-xl font-semibold text-ink">Session opened elsewhere</h1>
        <p className="mt-2 text-sm text-stone-600">
          Your assessment was opened in another browser or device. Only one
          session is allowed. Please contact the recruitment team.
        </p>
        <LinkButton href={`/drive/${code}`} className="mt-6">
          Back to drive page
        </LinkButton>
      </div>
    </PublicShell>
  );
}
