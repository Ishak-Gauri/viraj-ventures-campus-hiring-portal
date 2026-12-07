import { redirect } from "next/navigation";
import { AlertTriangle, CheckCircle2, Clock, FileText, ListChecks, Save, Send, Timer } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCandidateSession } from "@/lib/candidate-session";
import { PublicShell } from "@/components/public-shell";
import { Card } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { StartPanel } from "./start-panel";
import type { CandidatePaths } from "@/lib/candidate-urls";
import { tabRuleText } from "@/lib/proctoring";
import { proctorRuleForAttempt } from "@/lib/proctor-rule";
import { ShieldAlert } from "lucide-react";


const TYPE_LABEL: Record<string, string> = {
  SINGLE_CHOICE: "Single choice",
  MULTIPLE_CHOICE: "Multiple choice (one or more correct)",
  TRUE_FALSE: "True / False",
  SUBJECTIVE: "Written (subjective)",
};

/** Instructions + start screen. Rendered at /assessment/{role}/{candidateId}. */
export async function InstructionsView({ paths }: { paths: CandidatePaths }) {
  const session = await getCandidateSession();
  if (!session) redirect("/");

  const attempt = await prisma.attempt.findUnique({
    where: { id: session.aid },
    select: {
      state: true,
      sessionNonce: true,
      candidate: { select: { fullName: true, rollNumber: true, candidateCode: true, drive: { select: { name: true, code: true } } } },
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
  if (attempt.sessionNonce !== session.nonce) return <SessionReplaced code={attempt.candidate.drive.code} />;
  if (attempt.state === "IN_PROGRESS") redirect(paths.take);
  if (attempt.state !== "REGISTERED") redirect(paths.submitted);

  const a = attempt.assessment;
  const tabRule = tabRuleText(await proctorRuleForAttempt(session.aid));
  const snap = (a.publishedSnapshot ?? {}) as { totalQuestions?: number; totalMarks?: number; questionTypes?: string[]; sections?: { title: string; questionCount: number }[] };

  return (
    <PublicShell
      right={
        <span className="text-right text-sm leading-tight">
          <span className="block font-medium text-slate-900">{attempt.candidate.fullName}</span>
          <span className="block text-xs text-slate-500">{attempt.candidate.rollNumber}{attempt.candidate.candidateCode ? ` · ID ${attempt.candidate.candidateCode}` : ""}</span>
        </span>
      }
    >
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <p className="text-sm font-medium text-brand-700">{attempt.candidate.drive.name}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">{a.title}</h1>
        {attempt.candidate.candidateCode && (
          <p className="mt-3 inline-flex flex-wrap items-center gap-2 rounded-lg border border-brand-300 bg-brand-50 px-3 py-2 text-sm text-brand-900">
            Your Candidate ID: <b className="font-mono tracking-wider">{attempt.candidate.candidateCode}</b>
            <span className="text-xs text-brand-800">— note it down; quote it when you contact the recruitment team.</span>
          </p>
        )}

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <Card className="p-4">
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500"><Clock className="h-3.5 w-3.5" aria-hidden /> Duration</p>
            <p className="mt-1 text-xl font-semibold">{a.durationMinutes} min</p>
          </Card>
          <Card className="p-4">
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500"><ListChecks className="h-3.5 w-3.5" aria-hidden /> Questions</p>
            <p className="mt-1 text-xl font-semibold">{snap.totalQuestions ?? "—"}</p>
          </Card>
          <Card className="p-4">
            <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500"><FileText className="h-3.5 w-3.5" aria-hidden /> Maximum marks</p>
            <p className="mt-1 text-xl font-semibold">{snap.totalMarks ?? "—"}</p>
          </Card>
        </div>

        <Card className="mt-6 p-6">
          <h2 className="flex items-center gap-2 font-semibold text-slate-900">
            Instructions
            <span className="attention-once inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
              <AlertTriangle className="blink-icon h-3.5 w-3.5" aria-hidden /> Read carefully
            </span>
          </h2>
          <ul className="mt-4 space-y-3 text-sm text-slate-700">
            {snap.sections?.length ? (
              <li className="flex gap-3"><ListChecks className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                <span>Sections: {snap.sections.map((s) => `${s.title} (${s.questionCount})`).join(" · ")}</span></li>
            ) : null}
            {snap.questionTypes?.length ? (
              <li className="flex gap-3"><FileText className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
                <span>Question types: {snap.questionTypes.map((t) => TYPE_LABEL[t] ?? t).join(", ")}.</span></li>
            ) : null}
            <li className="flex gap-3"><Timer className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
              <span>The timer starts only when you click <b>Start assessment</b>. <span className="mark-hl">It is controlled by the server and keeps running if you close the browser or lose connection.</span></span></li>
            <li className="flex gap-3"><Save className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
              <span>Answers are saved automatically. If your connection drops, keep the page open — answers sync when it returns.</span></li>
            <li className="flex gap-3"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
              <span>Use <b>Next</b>, <b>Previous</b> or the question palette to move freely between questions. Use <b>Mark for review</b> to revisit a question later.</span></li>
            <li className={a.negativeMarking ? "attention flex gap-3 rounded-lg border-2 bg-amber-50 p-3" : "flex gap-3"}><AlertTriangle className={`mt-0.5 h-4 w-4 shrink-0 text-amber-600${a.negativeMarking ? " blink-icon" : ""}`} aria-hidden />
              <span>{a.negativeMarking ? <><b className="mark-hl">Negative marking applies:</b> incorrect objective answers deduct the marks shown on the question. Unanswered questions score zero.</> : "There is no negative marking. Unanswered questions score zero."}</span></li>
            <li className="flex gap-3"><Send className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" aria-hidden />
              <span>When time runs out, your saved answers are submitted automatically. <span className="mark-hl">After submission, answers cannot be changed.</span></span></li>
            {tabRule && (
              <li className="attention-danger flex gap-3 rounded-lg bg-red-50 p-3 text-red-800"><ShieldAlert className="blink-icon mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                <span className="font-medium">{tabRule}</span></li>
            )}
          </ul>
          {a.instructions && (
            <div className="attention mt-6 rounded-lg border-2 bg-amber-50 p-4 text-sm text-slate-800">
              <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-amber-800">
                <AlertTriangle className="blink-icon h-3.5 w-3.5" aria-hidden /> Special instructions for this test
              </p>
              <div className="whitespace-pre-line">{a.instructions}</div>
            </div>
          )}
        </Card>

        <StartPanel paths={paths} />
      </div>
    </PublicShell>
  );
}

function SessionReplaced({ code }: { code: string }) {
  return (
    <PublicShell>
      <div className="mx-auto max-w-lg px-4 py-20 text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-amber-500" aria-hidden />
        <h1 className="mt-4 text-xl font-semibold">Session opened elsewhere</h1>
        <p className="mt-2 text-sm text-slate-600">
          Your assessment was opened in another browser or device. Only one session is allowed. Please contact the recruitment team.
        </p>
        <LinkButton href={`/drive/${code}`} className="mt-6">
          Back to drive page
        </LinkButton>
      </div>
    </PublicShell>
  );
}
