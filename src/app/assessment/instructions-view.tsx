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
  ShieldAlert,
  ShieldCheck,
  Timer,
  Wifi,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getCandidateSession } from "@/lib/candidate-session";
import { PublicShell, PUBLIC_CONTAINER } from "@/components/public-shell";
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

type Tone = "brand" | "amber" | "red";

/**
 * One numbered instruction row.
 * - brand: plain white card
 * - amber: important rule  -> whole box blinks pale yellow <-> bright yellow (.notice-amber)
 * - red:   critical rule   -> whole box blinks light red <-> strong red (.notice-red)
 * Text inside a blinking box is ONE colour; key sentences are bold, never highlighted.
 */
function Rule({
  n,
  icon: Icon,
  title,
  children,
  tone = "brand",
}: {
  n: number;
  icon: typeof Clock;
  title: string;
  children: React.ReactNode;
  tone?: Tone;
}) {
  const box =
    tone === "red"
      ? "notice-red border-2"
      : tone === "amber"
        ? "notice-amber border-2"
        : "border border-slate-200 bg-white transition hover:border-brand-300";
  const dot =
    tone === "red"
      ? "bg-red-600 text-white"
      : tone === "amber"
        ? "bg-amber-500 text-white"
        : "bg-ink text-brand-300";
  const iconTone =
    tone === "red"
      ? "notice-icon-blink text-red-600"
      : tone === "amber"
        ? "notice-icon-blink text-amber-600"
        : "text-brand-700";
  const titleTone =
    tone === "red"
      ? "text-red-900"
      : tone === "amber"
        ? "text-amber-950"
        : "text-slate-900";
  const bodyTone =
    tone === "red"
      ? "text-red-900"
      : tone === "amber"
        ? "text-amber-950"
        : "text-slate-600";
  return (
    <li className={`flex gap-4 rounded-xl p-4 ${box}`}>
      <span
        className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums ${dot}`}
      >
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <p
          className={`flex items-center gap-2 text-sm font-semibold ${titleTone}`}
        >
          <Icon className={`h-4 w-4 shrink-0 ${iconTone}`} aria-hidden />{" "}
          {title}
        </p>
        <div className={`mt-1 text-sm leading-relaxed ${bodyTone}`}>
          {children}
        </div>
      </div>
    </li>
  );
}

function Group({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h3 className="mb-3 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
        {label}
        <span
          className="h-px flex-1 bg-gradient-to-r from-slate-200 to-transparent"
          aria-hidden
        />
      </h3>
      <ol className="space-y-3">{children}</ol>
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
      right={
        <span className="text-right text-sm leading-tight">
          <span className="block font-medium text-slate-900">{c.fullName}</span>
          <span className="block text-xs text-slate-500">
            {c.rollNumber}
            {c.candidateCode ? ` · ID ${c.candidateCode}` : ""}
          </span>
        </span>
      }
    >
      <div className={`${PUBLIC_CONTAINER} py-8 sm:py-10`}>
        {/* Hero */}
        <div className="relative overflow-hidden rounded-3xl bg-ink px-6 py-7 text-white shadow-xl sm:px-9 sm:py-9">
          <div
            className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-brand-500/20 blur-3xl"
            aria-hidden
          />
          <div
            className="pointer-events-none absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-brand-300/10 blur-3xl"
            aria-hidden
          />
          <div className="relative">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-300">
              {c.drive.name}
              {c.role ? ` · ${c.role.title}` : ""}
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-4xl">
              {a.title}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-300">
              Welcome, {c.fullName.split(" ")[0]}. Please read every instruction
              below before you begin — the timer starts the moment you click{" "}
              <b className="text-white">Start assessment</b>.
            </p>

            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {stats.map((s) => (
                <div
                  key={s.label}
                  className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3 backdrop-blur"
                >
                  <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-slate-400">
                    <s.icon
                      className="h-3.5 w-3.5 text-brand-300"
                      aria-hidden
                    />{" "}
                    {s.label}
                  </p>
                  <p className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl">
                    {s.value}
                  </p>
                </div>
              ))}
            </div>

            {c.candidateCode && (
              <p className="mt-5 inline-flex flex-wrap items-center gap-2 rounded-xl border border-brand-300/40 bg-brand-300/10 px-3 py-2 text-sm">
                <BadgeCheck className="h-4 w-4 text-brand-300" aria-hidden />
                Candidate ID{" "}
                <b className="font-mono tracking-widest text-brand-300">
                  {c.candidateCode}
                </b>
                <span className="text-xs text-slate-400">
                  · note it down; quote it when you contact the recruitment team
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
          {/* Instructions */}
          <div className="space-y-8">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-semibold text-slate-900">
                Instructions
              </h2>
              <span className="notice-amber inline-flex items-center gap-1.5 rounded-full border-2 px-3 py-0.5 text-xs font-bold text-amber-950">
                <AlertTriangle
                  className="notice-icon-blink h-3.5 w-3.5 text-amber-600"
                  aria-hidden
                />
                Read carefully
              </span>
            </div>

            {a.instructions && (
              <div
                role="note"
                className="notice-amber rounded-2xl border-2 p-5 text-sm text-amber-950"
              >
                <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-amber-950">
                  <AlertTriangle
                    className="notice-icon-blink h-3.5 w-3.5 text-amber-600"
                    aria-hidden
                  />{" "}
                  Special instructions for this test
                </p>
                <div className="whitespace-pre-line font-medium leading-relaxed">
                  {a.instructions}
                </div>
              </div>
            )}

            <Group label="How the test works">
              <Rule
                n={next()}
                icon={Timer}
                title="Server-controlled timer"
                tone="amber"
              >
                The timer starts only when you click <b>Start assessment</b>.{" "}
                <b>
                  It keeps running if you close the browser or lose your
                  connection
                </b>{" "}
                — it never pauses.
              </Rule>
              <Rule n={next()} icon={Save} title="Answers save automatically">
                Every answer is saved as you go. If the internet drops, keep the
                page open — your answers are kept on this device and sync when
                it returns.
              </Rule>
              <Rule
                n={next()}
                icon={CheckCircle2}
                title="Move freely between questions"
              >
                Use <b>Next</b>, <b>Previous</b> or the question palette. Use{" "}
                <b>Mark for review</b> to come back to a question later.
              </Rule>
            </Group>

            <Group label="Scoring">
              {snap.questionTypes?.length ? (
                <Rule n={next()} icon={FileText} title="Question types">
                  {snap.questionTypes
                    .map((t) => TYPE_LABEL[t] ?? t)
                    .join(" · ")}
                </Rule>
              ) : null}
              <Rule
                n={next()}
                icon={AlertTriangle}
                title={
                  a.negativeMarking
                    ? "Negative marking applies"
                    : "No negative marking"
                }
                tone={a.negativeMarking ? "amber" : "brand"}
              >
                {a.negativeMarking ? (
                  <>
                    <b>
                      A wrong objective answer deducts the marks shown on the
                      question.
                    </b>{" "}
                    Unanswered questions score zero — skip if you are unsure.
                  </>
                ) : (
                  "Wrong answers do not cost marks. Unanswered questions score zero, so attempt every question."
                )}
              </Rule>
            </Group>

            <Group label="Rules & integrity">
              <Rule
                n={next()}
                icon={Send}
                title="Automatic submission"
                tone="amber"
              >
                When time runs out, your saved answers are submitted
                automatically.{" "}
                <b>After submission, answers cannot be changed.</b>
              </Rule>
              {tabRule && (
                <Rule
                  n={next()}
                  icon={ShieldAlert}
                  title="Stay on the test page"
                  tone="red"
                >
                  <span className="font-semibold">{tabRule}</span>
                </Rule>
              )}
              <Rule n={next()} icon={ShieldCheck} title="Work on your own">
                No outside help, other people or other devices. Only one session
                is allowed — opening the test elsewhere ends this one.
              </Rule>
            </Group>
          </div>

          {/* Right column */}
          <aside className="space-y-5 lg:sticky lg:top-6 lg:self-start">
            {sections.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                  Test structure
                </p>
                <ul className="mt-3 divide-y divide-slate-100">
                  {sections.map((s, i) => (
                    <li
                      key={i}
                      className="flex items-center justify-between gap-3 py-2.5 text-sm"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-slate-100 text-xs font-semibold text-slate-600">
                          {i + 1}
                        </span>
                        <span className="truncate text-slate-800">
                          {s.title}
                        </span>
                      </span>
                      <span className="shrink-0 rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold tabular-nums text-brand-800 ring-1 ring-brand-200">
                        {s.questionCount} Q
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
                Before you start
              </p>
              <ul className="mt-3 space-y-2.5 text-sm text-slate-700">
                <li className="flex gap-2.5">
                  <MonitorSmartphone
                    className="mt-0.5 h-4 w-4 shrink-0 text-brand-700"
                    aria-hidden
                  />{" "}
                  Laptop or desktop with Chrome, Edge, Firefox or Safari
                </li>
                <li className="flex gap-2.5">
                  <Wifi
                    className="mt-0.5 h-4 w-4 shrink-0 text-brand-700"
                    aria-hidden
                  />{" "}
                  Stable internet connection
                </li>
                <li className="flex gap-2.5">
                  <Clock
                    className="mt-0.5 h-4 w-4 shrink-0 text-brand-700"
                    aria-hidden
                  />{" "}
                  {a.durationMinutes} free minutes without interruption
                </li>
              </ul>
            </div>

            <StartPanel paths={paths} />
          </aside>
        </div>
      </div>
    </PublicShell>
  );
}

function SessionReplaced({ code }: { code: string }) {
  return (
    <PublicShell>
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <AlertTriangle
          className="mx-auto h-10 w-10 text-amber-500"
          aria-hidden
        />
        <h1 className="mt-4 text-xl font-semibold">Session opened elsewhere</h1>
        <p className="mt-2 text-sm text-slate-600">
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
