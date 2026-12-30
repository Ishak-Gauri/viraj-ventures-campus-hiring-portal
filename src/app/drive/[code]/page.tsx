import { notFound } from "next/navigation";
import { htmlToText, looksLikeHtml } from "@/lib/rich-html";
import { RichHtml } from "@/components/rich-html";
import { effectiveExperience, experienceRuleText, yearsText } from "@/lib/eligibility";
import Link from "next/link";
import { CalendarDays, CheckCircle2, ChevronRight, Clock, ListChecks } from "lucide-react";
import { prisma } from "@/lib/db";
import { PublicShell, PUBLIC_CONTAINER, HrContactCard } from "@/components/public-shell";
import { ProctorNotice } from "@/components/proctor-notice";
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
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { code } = await params;
  const wantsEdit = (await searchParams).edit === "1";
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
      // Experience for this role: its own rule, else the drive's (null text = anyone)
      expMin: effectiveExperience(drive, r).min,
      expMax: effectiveExperience(drive, r).max,
      expText: (() => {
        const e = effectiveExperience(drive, r);
        return experienceRuleText(e.min, e.max) ?? "Anyone";
      })(),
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
          candidate: {
            select: {
              fullName: true,
              candidateCode: true,
              roleId: true,
              email: true,
              mobile: true,
              college: true,
              course: true,
              specialization: true,
              rollNumber: true,
              graduationYear: true,
              experienceYears: true,
              extra: true,
            },
          },
        },
      })
    : null;

  const notStarted = drive.startsAt != null && now < drive.startsAt;
  const daysLeft = drive.endsAt ? Math.ceil((drive.endsAt.getTime() - now.getTime()) / 86_400_000) : null;
  const status = closed
    ? { dot: "bg-slate-400", text: notStarted && drive.startsAt ? `Registration opens ${formatDateTime(drive.startsAt)}` : "Registration closed" }
    : {
        dot: "bg-emerald-500",
        text: daysLeft == null ? "Registration open" : daysLeft <= 1 ? "Registration closes today" : `Registration open · closes in ${daysLeft} days`,
      };
  const eligibility: [string, string][] = [
    ...(drive.colleges.length ? ([["Colleges", drive.colleges.join(", ")]] as [string, string][]) : []),
    ...(drive.eligibleCourses.length ? ([["Courses", drive.eligibleCourses.join(", ")]] as [string, string][]) : []),
    ...(drive.graduationYears.length ? ([["Passing-out year", yearsText(drive.graduationYears)]] as [string, string][]) : []),
    ...(roles.length && new Set(roles.map((r) => r.expText)).size > 1
      ? ([["Work experience", "Depends on the job role — see the Experience column in Job roles"]] as [string, string][])
      : roles.length
        ? roles[0].expText !== "Anyone"
          ? ([["Work experience", roles[0].expText]] as [string, string][])
          : []
        : expRule
          ? ([["Work experience", expRule]] as [string, string][])
          : []),
  ];
  const rules = [
    "Use a laptop or desktop with a current Chrome, Edge, Firefox or Safari.",
    "Keep a stable internet connection. Answers are saved automatically.",
    "The timer starts when you begin and does not pause, even if you disconnect.",
  ];

  const facts = [
    {
      icon: Clock,
      label: "Test time",
      value: roles.length ? durationLabel(roles.map((r) => r.duration)) : `${drive.assessment?.durationMinutes ?? "—"} minutes`,
    },
    {
      icon: ListChecks,
      label: roles.length ? "Job roles" : "Questions",
      value: roles.length ? `${roles.length} role${roles.length === 1 ? "" : "s"}, one test each` : String(snap?.totalQuestions ?? "—"),
    },
    {
      icon: CalendarDays,
      label: "Registration window",
      value: `${drive.startsAt ? formatDateTime(drive.startsAt) : "Open now"}${drive.endsAt ? ` – ${formatDateTime(drive.endsAt)}` : " · no end date"}`,
    },
  ];
  const box = "overflow-hidden rounded-2xl border border-[#e6d9bf] bg-[#fffcf6] shadow-[0_1px_2px_rgba(95,77,49,0.06),0_16px_40px_-28px_rgba(95,77,49,0.35)]";
  const boxHead = "border-b border-[#e6d9bf] px-6 py-5";

  return (
    <PublicShell dark>
      {/* Page header */}
      <section className="relative border-b border-brand-300/30 bg-ink bg-[radial-gradient(55%_90%_at_90%_0%,rgba(227,205,166,0.10),transparent_70%)] text-white">
        <div className={`${PUBLIC_CONTAINER} pb-10 pt-8 sm:pb-12 sm:pt-10`}>
          <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link href="/#drives" className="transition-colors hover:text-white">
                  Open drives
                </Link>
              </li>
              <li aria-hidden>
                <ChevronRight className="h-3.5 w-3.5" />
              </li>
              <li className="truncate text-slate-200" aria-current="page">
                {drive.name}
              </li>
            </ol>
          </nav>
          <div className="mt-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 max-w-3xl">
              <h1 className="text-3xl font-semibold tracking-[-0.025em] text-white sm:text-[2.75rem] sm:leading-[1.1]">{drive.name}</h1>
              {drive.description && <p className="mt-4 line-clamp-3 whitespace-pre-line text-base leading-relaxed text-slate-400 sm:text-lg">{htmlToText(drive.description).split("\n")[0]}</p>}
            </div>
            <p className="inline-flex shrink-0 items-center gap-2 self-start rounded-full border border-white/10 bg-white/[0.05] px-3 py-1.5 text-sm font-medium text-slate-200">
              <span className={`h-2 w-2 rounded-full ${status.dot}`} aria-hidden />
              {status.text}
            </p>
          </div>
          <dl className="mt-10 grid divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-white/[0.03] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {facts.map((f) => (
              <div key={f.label} className="min-w-0">
                <dt className="flex items-center gap-2 px-5 pt-4 text-sm text-slate-400">
                  <f.icon className="h-4 w-4 shrink-0 text-brand-300" aria-hidden /> {f.label}
                </dt>
                <dd className="px-5 pb-4 pt-1.5 text-[15px] font-semibold tabular-nums text-white">{f.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className={`${PUBLIC_CONTAINER} grid gap-10 py-10 lg:grid-cols-[minmax(0,1fr)_460px] lg:gap-12 lg:py-12`}>
        {/* Registration first on phones, right column on desktop */}
        <div className="lg:order-2">
          <div className="lg:sticky lg:top-24">
            {mine && mine.state === "REGISTERED" && wantsEdit && !closed ? (
              // "Back — edit my details" from the instructions page: same form, filled in, saves over the registration.
              <CandidateEntry
                driveCode={drive.code}
                colleges={drive.colleges}
                courses={drive.eligibleCourses}
                graduationYears={drive.graduationYears}
                minExperienceYears={drive.minExperienceYears}
                maxExperienceYears={drive.maxExperienceYears}
                customFields={(drive.customFields as unknown as DriveCustomField[] | null) ?? []}
                tabRule={tabRule}
                roles={roles.map((r) => ({ id: r.id, title: r.title, duration: r.duration, questions: r.questions, expMin: r.expMin, expMax: r.expMax }))}
                editing
                initial={{
                  roleId: mine.candidate.roleId ?? "",
                  fullName: mine.candidate.fullName,
                  email: mine.candidate.email,
                  mobile: mine.candidate.mobile,
                  college: mine.candidate.college,
                  course: mine.candidate.course,
                  specialization: mine.candidate.specialization ?? "",
                  rollNumber: mine.candidate.rollNumber,
                  graduationYear: String(mine.candidate.graduationYear),
                  experienceYears: String(mine.candidate.experienceYears),
                  extra: (mine.candidate.extra as Record<string, string> | null) ?? {},
                }}
              />
            ) : mine && (mine.state === "REGISTERED" || mine.state === "IN_PROGRESS") ? (
              <div className="rounded-2xl border border-brand-300 bg-[#fffcf6] p-6">
                <h2 className="text-lg font-semibold text-ink">Welcome back, {mine.candidate.fullName.split(" ")[0]}</h2>
                <p className="mt-1 text-sm text-stone-600">
                  You are already registered for this drive on this browser
                  {mine.candidate.candidateCode ? ` (Candidate ID ${mine.candidate.candidateCode})` : ""}.
                </p>
                <LinkButton href={mine.state === "IN_PROGRESS" ? "/assessment/take" : "/assessment"} size="lg" className="mt-5 w-full">
                  {mine.state === "IN_PROGRESS" ? "Continue your test" : "Go to instructions"}
                </LinkButton>
                {mine.state === "REGISTERED" && !closed && (
                  <LinkButton href={`/drive/${drive.code}?edit=1`} variant="outline" className="mt-3 w-full">
                    Edit my details
                  </LinkButton>
                )}
              </div>
            ) : closed ? (
              <div className="rounded-2xl border border-[#e6d9bf] bg-[#fffcf6] p-6">
                <h2 className="text-lg font-semibold text-ink">{notStarted ? "Registration has not opened yet" : "Registration is closed"}</h2>
                <p className="mt-1 text-sm text-stone-600">
                  {notStarted && drive.startsAt
                    ? `You can register from ${formatDateTime(drive.startsAt)}.`
                    : "This drive is no longer accepting registrations. Contact the recruitment team if you think this is a mistake."}
                </p>
              </div>
            ) : (
              <CandidateEntry
                driveCode={drive.code}
                colleges={drive.colleges}
                courses={drive.eligibleCourses}
                graduationYears={drive.graduationYears}
                minExperienceYears={drive.minExperienceYears}
                maxExperienceYears={drive.maxExperienceYears}
                customFields={(drive.customFields as unknown as DriveCustomField[] | null) ?? []}
                tabRule={tabRule}
                roles={roles.map((r) => ({ id: r.id, title: r.title, duration: r.duration, questions: r.questions, expMin: r.expMin, expMax: r.expMax }))}
              />
            )}
          </div>
        </div>

        <div className="min-w-0 space-y-8 lg:order-1">
          {/* Full "About this drive" (rich text: headings, lists, images, videos) */}
          {looksLikeHtml(drive.description) && (
            <section aria-labelledby="about-title" className={box}>
              <h2 id="about-title" className={`${boxHead} text-lg font-semibold tracking-tight text-ink`}>
                About this drive
              </h2>
              <RichHtml value={drive.description} className="px-6 py-5 text-[15px] text-stone-700" />
            </section>
          )}

          {roles.length > 0 && (
            <section aria-labelledby="roles-title" className={box}>
              <div className={boxHead}>
                <h2 id="roles-title" className="text-lg font-semibold tracking-tight text-ink">
                  Job roles
                </h2>
                <p className="mt-1 text-sm text-stone-600">Each role has its own test. You choose one role when you register.</p>
              </div>
              {/* Phones: stacked rows */}
              <ul className="divide-y divide-[#efe5d1] sm:hidden">
                {roles.map((r) => (
                  <li key={r.id} className="px-5 py-4">
                    <p className="font-semibold text-ink">{r.title}</p>
                    {r.description && <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-stone-600">{r.description}</p>}
                    <p className="mt-2 text-sm tabular-nums text-brand-800">
                      {r.duration} min{r.questions ? ` · ${r.questions} questions` : ""} · {r.expText}
                    </p>
                  </li>
                ))}
              </ul>
              {/* Larger screens: a real table with column lines */}
              <table className="hidden w-full text-left text-sm sm:table">
                <thead>
                  <tr className="divide-x divide-white/10 bg-ink text-xs font-semibold text-brand-300">
                    <th scope="col" className="px-6 py-2.5 font-medium">Role</th>
                    <th scope="col" className="w-40 px-4 py-2.5 font-medium">Experience</th>
                    <th scope="col" className="w-28 px-4 py-2.5 text-right font-medium">Test time</th>
                    <th scope="col" className="w-28 px-4 py-2.5 text-right font-medium">Questions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#efe5d1]">
                  {roles.map((r) => (
                    <tr key={r.id} className="divide-x divide-[#efe5d1] align-top transition-colors hover:bg-brand-50">
                      <td className="px-6 py-4">
                        <p className="font-semibold text-ink">{r.title}</p>
                        {r.description && <p className="mt-1 line-clamp-2 leading-relaxed text-stone-600">{r.description}</p>}
                      </td>
                      <td className="px-4 py-4 text-stone-700">{r.expText}</td>
                      <td className="whitespace-nowrap px-4 py-4 text-right font-medium tabular-nums text-brand-800">{r.duration} min</td>
                      <td className="whitespace-nowrap px-4 py-4 text-right tabular-nums text-stone-700">{r.questions ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}

          {eligibility.length > 0 && (
            <section aria-labelledby="elig-title" className={box}>
              <h2 id="elig-title" className={`${boxHead} text-lg font-semibold tracking-tight text-ink`}>
                Who can apply
              </h2>
              <dl className="divide-y divide-[#efe5d1] text-sm">
                {eligibility.map(([k, v]) => (
                  <div key={k} className="grid sm:grid-cols-[11rem_minmax(0,1fr)]">
                    <dt className="px-6 pb-1 pt-3 font-medium text-stone-500 sm:border-r sm:border-[#efe5d1] sm:bg-[#f8f1e3] sm:py-3.5">{k}</dt>
                    <dd className="break-words px-6 pb-3 pt-0 font-medium text-ink sm:py-3.5">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <section aria-labelledby="rules-title" className={box}>
            <h2 id="rules-title" className={`${boxHead} text-lg font-semibold tracking-tight text-ink`}>
              Before you start
            </h2>
            <ul className="divide-y divide-[#efe5d1] text-sm">
              {rules.map((r) => (
                <li key={r} className="grid grid-cols-[3.25rem_minmax(0,1fr)]">
                  <span className="grid place-items-center border-r border-[#efe5d1]">
                    <CheckCircle2 className="h-[18px] w-[18px] text-brand-700" aria-hidden />
                  </span>
                  <span className="px-5 py-3.5 leading-relaxed text-stone-700">{r}</span>
                </li>
              ))}
            </ul>
            {tabRule && <ProctorNotice text={tabRule} className="m-4 sm:m-5" />}
          </section>

          <HrContactCard title="Questions about this drive?" />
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
