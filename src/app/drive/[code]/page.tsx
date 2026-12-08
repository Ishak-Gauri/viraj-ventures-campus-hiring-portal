import { notFound } from "next/navigation";
import { experienceRuleText, yearsText } from "@/lib/eligibility";
import { AlertTriangle, CalendarDays, Clock, ListChecks } from "lucide-react";
import { prisma } from "@/lib/db";
import { PublicShell, PUBLIC_CONTAINER, HrContactCard } from "@/components/public-shell";
import { Card } from "@/components/ui/card";
import { formatDateTime } from "@/lib/utils";
import type { DriveCustomField } from "@/lib/types";
import { CandidateEntry } from "./candidate-entry";
import { assessmentLive, driveLive } from "@/lib/drive-live";
import { getCandidateSession } from "@/lib/candidate-session";
import { getSettings } from "@/lib/settings";
import { proctorRule, tabRuleText } from "@/lib/proctoring";
import { LinkButton } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const d = await prisma.drive.findUnique({
    where: { code },
    select: { name: true },
  });
  return { title: d?.name ?? "Recruitment drive" };
}

export default async function DrivePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const drive = await prisma.drive.findUnique({
    where: { code: code.toLowerCase() },
    include: {
      assessment: {
        select: {
          durationMinutes: true,
          publishedSnapshot: true,
          status: true,
        },
      },
      roles: {
        orderBy: { order: "asc" },
        include: {
          assessment: {
            select: {
              durationMinutes: true,
              publishedSnapshot: true,
              status: true,
            },
          },
        },
      },
    },
  });
  if (!drive || drive.status === "DRAFT" || drive.status === "ARCHIVED")
    notFound();

  const now = new Date();
  const expRule = experienceRuleText(
    drive.minExperienceYears,
    drive.maxExperienceYears,
  );
  const closed =
    !driveLive(drive) || (drive.endsAt != null && now >= drive.endsAt);
  const roles = drive.roles
    .filter((r) => assessmentLive(r.assessment))
    .map((r) => ({
      id: r.id,
      title: r.title,
      description: r.description,
      duration: r.assessment.durationMinutes,
      questions:
        (
          (r.assessment.publishedSnapshot ?? null) as {
            totalQuestions?: number;
          } | null
        )?.totalQuestions ?? null,
    }));
  const snap = (drive.assessment?.publishedSnapshot ?? null) as {
    totalQuestions?: number;
  } | null;
  const settings = await getSettings();
  const tabRule = tabRuleText(proctorRule(settings, drive));

  // Already registered in this browser? Offer to continue instead of registering again.
  const session = await getCandidateSession();
  const mine = session
    ? await prisma.attempt.findFirst({
        where: {
          id: session.aid,
          sessionNonce: session.nonce,
          candidate: { driveId: drive.id },
        },
        select: {
          state: true,
          candidate: { select: { fullName: true, candidateCode: true } },
        },
      })
    : null;

  return (
    <PublicShell>
      <div
        className={`${PUBLIC_CONTAINER} grid gap-8 py-10 lg:grid-cols-[1fr_440px]`}
      >
        <div>
          <p className="text-sm font-medium text-brand-700">
            Recruitment drive
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-slate-900">
            {drive.name}
          </h1>
          {drive.description && (
            <p className="mt-4 whitespace-pre-line text-slate-600">
              {drive.description}
            </p>
          )}

          <dl className="mt-8 grid gap-4 sm:grid-cols-3">
            <Card className="p-4">
              <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                <Clock className="h-3.5 w-3.5" aria-hidden /> Duration
              </dt>
              <dd className="mt-1 font-semibold text-slate-900">
                {roles.length
                  ? durationLabel(roles.map((r) => r.duration))
                  : `${drive.assessment?.durationMinutes ?? "—"} minutes`}
              </dd>
            </Card>
            <Card className="p-4">
              <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                <ListChecks className="h-3.5 w-3.5" aria-hidden /> Questions
              </dt>
              <dd className="mt-1 font-semibold text-slate-900">
                {roles.length
                  ? `${roles.length} job role(s)`
                  : (snap?.totalQuestions ?? "—")}
              </dd>
            </Card>
            <Card className="p-4">
              <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden /> Window
              </dt>
              <dd className="mt-1 text-sm font-semibold text-slate-900">
                {drive.startsAt ? formatDateTime(drive.startsAt) : "Open now"}
                {drive.endsAt ? ` – ${formatDateTime(drive.endsAt)}` : ""}
              </dd>
            </Card>
          </dl>

          {roles.length > 0 && (
            <Card className="mt-6 overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-3">
                <h2 className="font-semibold text-slate-900">Open roles</h2>
                <p className="text-xs text-slate-500">
                  Each role has its own test. Choose your role in the
                  registration form.
                </p>
              </div>
              <ul className="divide-y divide-slate-100">
                {roles.map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-900">{r.title}</p>
                      {r.description && (
                        <p className="text-xs text-slate-500">
                          {r.description}
                        </p>
                      )}
                    </div>
                    <span className="text-xs text-slate-500">
                      {r.duration} min
                      {r.questions ? ` · ${r.questions} questions` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {(drive.colleges.length > 0 ||
            drive.eligibleCourses.length > 0 ||
            drive.graduationYears.length > 0 ||
            expRule) && (
            <Card className="mt-6 p-5 text-sm">
              <h2 className="font-semibold text-slate-900">Eligibility</h2>
              <ul className="mt-2 space-y-1 text-slate-600">
                {drive.colleges.length > 0 && (
                  <li>Colleges: {drive.colleges.join(", ")}</li>
                )}
                {drive.eligibleCourses.length > 0 && (
                  <li>Courses: {drive.eligibleCourses.join(", ")}</li>
                )}
                {drive.graduationYears.length > 0 && (
                  <li>Graduation year: {yearsText(drive.graduationYears)}</li>
                )}
                {expRule && <li>Work experience: {expRule}</li>}
              </ul>
            </Card>
          )}

          {/* One uniform yellow notice: the whole box blinks, text is a single colour (no per-line highlights). */}
          <div
            role="note"
            className="notice-amber mt-6 rounded-xl border-2 p-4 text-sm text-amber-950"
          >
            <p className="flex items-center gap-2 text-base font-bold">
              <AlertTriangle
                className="notice-icon-blink h-5 w-5 shrink-0 text-amber-600"
                aria-hidden
              />
              Before you begin — please read
            </p>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 font-medium marker:text-amber-600">
              <li>
                Use a laptop or desktop with a current version of Chrome, Edge,
                Firefox or Safari.
              </li>
              <li>
                Ensure a stable internet connection. Answers are saved
                automatically.
              </li>
              <li>
                The timer does not pause once you start — it continues even if
                you disconnect.
              </li>
              {tabRule && <li>{tabRule}</li>}
            </ul>
          </div>

          <HrContactCard title="Questions? Contact the recruitment team" className="mt-6" />
        </div>

        <div>
          {mine &&
          (mine.state === "REGISTERED" || mine.state === "IN_PROGRESS") ? (
            <Card className="overflow-hidden">
              <div className="border-b border-brand-500/20 bg-ink px-6 py-4">
                <h2 className="font-semibold text-white">
                  Welcome back, {mine.candidate.fullName.split(" ")[0]}
                </h2>
                <p className="text-xs text-slate-400">
                  You are already registered for this drive on this browser
                  {mine.candidate.candidateCode
                    ? ` · Candidate ID ${mine.candidate.candidateCode}`
                    : ""}
                  .
                </p>
              </div>
              <div className="p-6">
                <LinkButton
                  href={
                    mine.state === "IN_PROGRESS"
                      ? "/assessment/take"
                      : "/assessment"
                  }
                  size="lg"
                  className="w-full"
                >
                  {mine.state === "IN_PROGRESS"
                    ? "Continue your test"
                    : "Go to instructions"}
                </LinkButton>
              </div>
            </Card>
          ) : closed ? (
            <Card className="p-6">
              <h2 className="font-semibold text-slate-900">
                Registration closed
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                This drive is not accepting registrations right now.
              </p>
            </Card>
          ) : (
            <CandidateEntry
              driveCode={drive.code}
              colleges={drive.colleges}
              courses={drive.eligibleCourses}
              graduationYears={drive.graduationYears}
              minExperienceYears={drive.minExperienceYears}
              maxExperienceYears={drive.maxExperienceYears}
              customFields={
                (drive.customFields as unknown as DriveCustomField[] | null) ??
                []
              }
              tabRule={tabRule}
              roles={roles.map((r) => ({
                id: r.id,
                title: r.title,
                duration: r.duration,
                questions: r.questions,
              }))}
            />
          )}
        </div>
      </div>
    </PublicShell>
  );
}

/** "46 minutes" when every role has the same test time, else "43–46 min (by role)". */
function durationLabel(mins: number[]) {
  const lo = Math.min(...mins);
  const hi = Math.max(...mins);
  return lo === hi ? `${lo} minutes` : `${lo}–${hi} min (by role)`;
}
