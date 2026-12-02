import { CheckCircle2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCandidateSession } from "@/lib/candidate-session";
import { PublicShell, SupportContact } from "@/components/public-shell";
import { Card } from "@/components/ui/card";
import { formatDateTime, formatDuration } from "@/lib/utils";
import { EndSession } from "./end-session";

export const dynamic = "force-dynamic";
export const metadata = { title: "Submitted" };

export default async function SubmittedPage({ searchParams }: { searchParams: Promise<{ reason?: string }> }) {
  const { reason } = await searchParams;
  const session = await getCandidateSession();
  const attempt = session
    ? await prisma.attempt.findUnique({
        where: { id: session.aid },
        select: { state: true, submittedAt: true, timeTakenSec: true, submitReason: true, candidate: { select: { fullName: true, candidateCode: true, rollNumber: true, drive: { select: { name: true } } } } },
      })
    : null;
  const submitted = attempt && !["REGISTERED", "IN_PROGRESS"].includes(attempt.state);
  const byTab = reason === "tab" || attempt?.submitReason === "TAB_SWITCH";

  return (
    <PublicShell>
      <div className="mx-auto max-w-xl px-4 py-16 sm:py-24">
        <Card className="p-8 text-center">
          <div className="bg-gold-gradient mx-auto grid h-14 w-14 place-items-center rounded-full shadow-lg shadow-brand-700/30">
            <CheckCircle2 className="h-8 w-8 text-ink" aria-hidden />
          </div>
          <h1 className="mt-5 text-2xl font-semibold text-slate-900">
            {submitted || byTab ? "Assessment submitted" : "Submission received"}
          </h1>
          {byTab && (
            <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm font-medium text-red-800">
              Your test was submitted automatically because you left the test window. Your saved answers have been recorded.
            </p>
          )}
          <p className="mt-3 text-slate-600">
            Thank you for attempting the assessment. Your responses have been successfully submitted. The HR team will
            review your assessment and share further updates regarding your recruitment status.
          </p>
          {submitted && attempt && (
            <dl className="mt-6 grid grid-cols-2 gap-3 rounded-lg bg-slate-50 p-4 text-left text-sm">
              <div>
                <dt className="text-slate-500">Drive</dt>
                <dd className="font-medium text-slate-900">{attempt.candidate.drive.name}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Submitted at</dt>
                <dd className="font-medium text-slate-900">{formatDateTime(attempt.submittedAt)}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Time taken</dt>
                <dd className="font-medium text-slate-900">{formatDuration(attempt.timeTakenSec)}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Candidate</dt>
                <dd className="font-medium text-slate-900">{attempt.candidate.fullName}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Candidate ID</dt>
                <dd className="font-mono font-semibold tracking-wider text-brand-800">{attempt.candidate.candidateCode ?? "—"}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Roll number</dt>
                <dd className="font-medium text-slate-900">{attempt.candidate.rollNumber}</dd>
              </div>
            </dl>
          )}
          <div className="mt-6 rounded-lg border border-brand-200 bg-brand-50/60 p-4 text-left">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-800">Questions? Contact</p>
            <SupportContact />
          </div>
          <p className="mt-6 text-xs text-slate-500">You have been logged out. You may now close this window.</p>
          <EndSession />
        </Card>
      </div>
    </PublicShell>
  );
}
