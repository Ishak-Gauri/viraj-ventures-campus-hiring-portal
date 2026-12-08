import { CheckCircle2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCandidateSession } from "@/lib/candidate-session";
import { PublicShell } from "@/components/public-shell";
import { Card } from "@/components/ui/card";
import { formatDateTime, formatDuration } from "@/lib/utils";
import { EndSession } from "./end-session";

/** Confirmation page. `reason` only picks the message; the stored submitReason is the truth. */
export async function SubmittedView({ reason }: { reason?: string }) {
  const session = await getCandidateSession();
  const attempt = session
    ? await prisma.attempt.findUnique({
        where: { id: session.aid },
        select: {
          state: true,
          submittedAt: true,
          timeTakenSec: true,
          submitReason: true,
          candidate: {
            select: {
              fullName: true,
              candidateCode: true,
              rollNumber: true,
              drive: { select: { name: true } },
            },
          },
        },
      })
    : null;
  const submitted =
    attempt && !["REGISTERED", "IN_PROGRESS"].includes(attempt.state);
  const byTab = reason === "tab" || attempt?.submitReason === "TAB_SWITCH";

  return (
    // `fit`: the card is centred between header and footer so the page fits one screen (no scrolling).
    <PublicShell fit>
      <div className="mx-auto w-full max-w-xl px-4 py-4 sm:py-6">
        <Card className="p-5 text-center sm:p-6">
          <div className="bg-gold-gradient mx-auto grid h-12 w-12 place-items-center rounded-full shadow-lg shadow-brand-700/30">
            <CheckCircle2 className="h-7 w-7 text-ink" aria-hidden />
          </div>
          <h1 className="mt-3 text-xl font-semibold text-slate-900 sm:text-2xl">
            {submitted || byTab
              ? "Assessment submitted"
              : "Submission received"}
          </h1>
          {byTab && (
            <p className="mt-3 rounded-lg bg-red-50 p-2.5 text-sm font-medium text-red-800">
              Your test was submitted automatically because you left the test
              window. Your saved answers have been recorded.
            </p>
          )}
          <p className="mt-3 text-sm leading-relaxed text-slate-600">
            Thank you for attempting the assessment. Your responses have been
            successfully submitted. The HR team will review your assessment and
            share further updates regarding your recruitment status.
          </p>
          {submitted && attempt && (
            <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2.5 rounded-lg bg-slate-50 p-3 text-left text-sm">
              <div>
                <dt className="text-slate-500">Drive</dt>
                <dd className="font-medium text-slate-900">
                  {attempt.candidate.drive.name}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Submitted at</dt>
                <dd className="font-medium text-slate-900">
                  {formatDateTime(attempt.submittedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Time taken</dt>
                <dd className="font-medium text-slate-900">
                  {formatDuration(attempt.timeTakenSec)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Candidate</dt>
                <dd className="font-medium text-slate-900">
                  {attempt.candidate.fullName}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Candidate ID</dt>
                <dd className="font-mono font-semibold tracking-wider text-brand-800">
                  {attempt.candidate.candidateCode ?? "—"}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Roll number</dt>
                <dd className="font-medium text-slate-900">
                  {attempt.candidate.rollNumber}
                </dd>
              </div>
            </dl>
          )}
          <p className="mt-4 text-xs text-slate-500">
            You have been logged out. You may now close this window.
          </p>
          <EndSession />
        </Card>
      </div>
    </PublicShell>
  );
}
