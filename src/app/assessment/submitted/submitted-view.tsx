import Link from "next/link";
import { AlertTriangle, CheckCircle2, Home } from "lucide-react";
import { prisma } from "@/lib/db";
import { getCandidateSession } from "@/lib/candidate-session";
import { PublicShell } from "@/components/public-shell";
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

  const rows: [string, React.ReactNode][] =
    submitted && attempt
      ? [
          ["Drive", attempt.candidate.drive.name],
          ["Candidate", attempt.candidate.fullName],
          ["Roll number", attempt.candidate.rollNumber],
          [
            "Candidate ID",
            <span key="id" className="font-mono font-semibold tracking-[0.12em] text-brand-800">
              {attempt.candidate.candidateCode ?? "—"}
            </span>,
          ],
          ["Submitted at", formatDateTime(attempt.submittedAt)],
          ["Time taken", formatDuration(attempt.timeTakenSec)],
        ]
      : [];

  return (
    // `fit`: the card is centred between header and footer so the page fits one screen.
    <PublicShell fit dark>
      <div className="mx-auto w-full max-w-2xl px-4 py-8 sm:py-12">
        <div className="overflow-hidden rounded-2xl border border-[#e6d9bf] bg-[#fffcf6] shadow-[0_1px_2px_rgba(95,77,49,0.06),0_28px_56px_-32px_rgba(95,77,49,0.45)]">
          {/* Black & gold header */}
          <div className="relative bg-ink bg-[radial-gradient(70%_120%_at_100%_0%,rgba(227,205,166,0.18),transparent_70%)] px-6 py-8 text-center text-white sm:px-10">
            <span className="bg-gold-gradient absolute inset-x-0 top-0 h-1" aria-hidden />
            <div className="bg-gold-gradient mx-auto grid h-14 w-14 place-items-center rounded-full shadow-[0_0_0_6px_rgba(227,205,166,0.12)]">
              <CheckCircle2 className="h-7 w-7 text-ink" aria-hidden />
            </div>
            <h1 className="mt-5 text-2xl font-semibold tracking-tight sm:text-3xl">
              {submitted || byTab ? "Assessment submitted" : "Submission received"}
            </h1>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-400">
              Thank you for attempting the assessment. The HR team will review your responses and share updates on your recruitment status.
            </p>
          </div>

          {byTab && (
            <p role="note" className="flex gap-3 border-b border-red-200 bg-red-50 px-6 py-4 text-sm font-medium text-red-900 sm:px-8">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden />
              Your test was submitted automatically because you left the test window. Your saved answers have been recorded.
            </p>
          )}

          {rows.length > 0 && (
            <dl className="divide-y divide-[#efe5d1] text-sm">
              {rows.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[9rem_minmax(0,1fr)] sm:grid-cols-[11rem_minmax(0,1fr)]">
                  <dt className="border-r border-[#efe5d1] bg-[#f8f1e3] px-6 py-3 font-medium text-stone-500 sm:px-8">{k}</dt>
                  <dd className="break-words px-5 py-3 font-medium text-ink">{v}</dd>
                </div>
              ))}
            </dl>
          )}

          <div className="flex flex-col gap-3 border-t border-[#e6d9bf] px-6 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <p className="text-xs text-stone-500">You have been logged out. Keep your Candidate ID for any queries.</p>
            <div className="flex shrink-0 gap-2">
              <Link
                href="/help"
                className="inline-flex h-10 items-center rounded-lg border border-[#dccdaf] bg-[#fffdf9] px-4 text-sm font-medium text-stone-700 transition-colors hover:border-brand-600 hover:text-ink"
              >
                Help
              </Link>
              <Link
                href="/"
                className="bg-gold-gradient group inline-flex h-10 items-center gap-2 rounded-lg px-5 text-sm font-semibold text-ink transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
              >
                <Home className="h-4 w-4" aria-hidden /> Back to home
              </Link>
            </div>
          </div>
          <EndSession />
        </div>
      </div>
    </PublicShell>
  );
}
