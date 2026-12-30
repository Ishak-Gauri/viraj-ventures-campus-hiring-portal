// E-mail notifications. The web request only puts a job in the queue (fast, never fails the
// candidate's action); the background worker loads the data, builds the mail and sends it.
// Each mail has a dedupe key, so a candidate never gets the same mail twice.
import { prisma } from "../db";
import { enqueue } from "../jobs";
import { getSettings, type AppSettings } from "../settings";
import { denseRank } from "../leaderboard";
import { driveAnalytics } from "../drive-analytics";
import { experienceText } from "../experience-levels";
import { tabRuleText } from "../proctoring";
import { proctorRuleForAttempt } from "../proctor-rule";
import type { SectionScore } from "../types";
import { mailConfigured, sendMail } from "./mailer";
import { modeLabel } from "../campus-request";
import { htmlToText } from "../rich-html";
import { experienceRuleText } from "../eligibility";
import {
  campusDeclinedEmail,
  campusDriveLiveEmail,
  campusRequestAckEmail,
  campusRequestTeamEmail,
  parseEmails,
  registrationEmail,
  submissionEmail,
  teamDriveReportEmail,
  teamResultEmail,
  type Brand,
} from "./templates";

const appUrl = () =>
  (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
const brand = (s: AppSettings): Brand => ({
  company: s.companyName,
  supportName: s.supportName,
  supportEmail: s.supportEmail,
  appUrl: appUrl(),
});

// ─── Queueing (called from web requests / scoring) — never throws ──────────────

async function safeEnqueue(fn: () => Promise<unknown>) {
  if (!mailConfigured()) return;
  try {
    await fn();
  } catch (err) {
    console.error("[mail] could not queue e-mail:", err);
  }
}

export const queueRegistrationMail = (candidateId: string) =>
  safeEnqueue(() =>
    enqueue(
      "mail.registered",
      { candidateId },
      { dedupeKey: `mail:reg:${candidateId}`, maxAttempts: 6 },
    ),
  );
export const queueSubmissionMail = (attemptId: string) =>
  safeEnqueue(() =>
    enqueue(
      "mail.submitted",
      { attemptId },
      { dedupeKey: `mail:sub:${attemptId}`, maxAttempts: 6 },
    ),
  );
export const queueResultMail = (attemptId: string) =>
  safeEnqueue(() =>
    enqueue(
      "mail.result",
      { attemptId },
      { dedupeKey: `mail:res:${attemptId}`, maxAttempts: 6 },
    ),
  );
/** Two separate jobs, so a retry of one never sends the other twice. */
export const queueCampusRequestMail = (requestId: string) =>
  safeEnqueue(async () => {
    await enqueue(
      "mail.campusRequest",
      { requestId, who: "team" },
      { dedupeKey: `mail:campus:team:${requestId}`, maxAttempts: 6 },
    );
    await enqueue(
      "mail.campusRequest",
      { requestId, who: "coordinator" },
      { dedupeKey: `mail:campus:ack:${requestId}`, maxAttempts: 6 },
    );
  });
/** Drive report to the team. One per drive per minute (double clicks do not send twice). */
export async function queueDriveReportMail(driveId: string, to: string[]) {
  await enqueue(
    "mail.driveReport",
    { driveId, to },
    {
      dedupeKey: `mail:drive:${driveId}:${Math.floor(Date.now() / 60_000)}`,
      maxAttempts: 4,
    },
  );
}

// ─── Worker handlers ───────────────────────────────────────────────────────────

export async function sendRegistrationMail(candidateId: string) {
  const s = await getSettings();
  if (!s.emailCandidateRegistration || !mailConfigured()) return;
  const c = await prisma.candidate.findUnique({
    where: { id: candidateId },
    select: {
      fullName: true,
      email: true,
      rollNumber: true,
      candidateCode: true,
      drive: { select: { name: true, code: true } },
      role: { select: { title: true } },
      attempt: {
        select: {
          id: true,
          assessment: { select: { title: true, durationMinutes: true } },
        },
      },
    },
  });
  if (!c || !c.attempt) return;
  const tabRule = tabRuleText(await proctorRuleForAttempt(c.attempt.id));
  const mail = registrationEmail(brand(s), {
    name: c.fullName,
    candidateCode: c.candidateCode,
    rollNumber: c.rollNumber,
    drive: c.drive.name,
    role: c.role?.title ?? null,
    test: c.attempt.assessment.title,
    durationMinutes: c.attempt.assessment.durationMinutes,
    driveUrl: `${appUrl()}/drive/${c.drive.code}`,
    tabRule,
  });
  await sendMail(c.email, mail, { tag: "registration" });
}

export async function sendSubmissionMail(attemptId: string) {
  const s = await getSettings();
  if (!s.emailCandidateSubmission || !mailConfigured()) return;
  const a = await prisma.attempt.findUnique({
    where: { id: attemptId },
    select: {
      state: true,
      submittedAt: true,
      timeTakenSec: true,
      submitReason: true,
      assessment: { select: { title: true } },
      candidate: {
        select: {
          fullName: true,
          email: true,
          candidateCode: true,
          drive: { select: { name: true } },
          role: { select: { title: true } },
        },
      },
      _count: { select: { questions: true } },
    },
  });
  if (!a || a.state === "REGISTERED" || a.state === "IN_PROGRESS") return;
  const answered = await prisma.attemptQuestion.count({
    where: { attemptId, status: "ANSWERED" },
  });
  const mail = submissionEmail(brand(s), {
    name: a.candidate.fullName,
    candidateCode: a.candidate.candidateCode,
    drive: a.candidate.drive.name,
    role: a.candidate.role?.title ?? null,
    test: a.assessment.title,
    submittedAt: a.submittedAt,
    timeTakenSec: a.timeTakenSec,
    reason: a.submitReason,
    answered,
    total: a._count.questions,
  });
  await sendMail(a.candidate.email, mail, { tag: "submission" });
}

export async function sendResultMail(attemptId: string) {
  const s = await getSettings();
  const to = parseEmails(s.teamEmails);
  if (!s.emailTeamResults || !to.length || !mailConfigured()) return;
  const a = await prisma.attempt.findUnique({
    where: { id: attemptId },
    select: {
      state: true,
      totalScore: true,
      maxScore: true,
      percentage: true,
      recommendation: true,
      sectionScores: true,
      timeTakenSec: true,
      tabSwitchCount: true,
      submitReason: true,
      candidate: {
        select: {
          id: true,
          driveId: true,
          fullName: true,
          candidateCode: true,
          rollNumber: true,
          email: true,
          mobile: true,
          college: true,
          course: true,
          graduationYear: true,
          experienceYears: true,
          drive: { select: { name: true } },
          role: { select: { title: true } },
        },
      },
    },
  });
  if (!a || a.state !== "EVALUATED") return;
  const c = a.candidate;
  // Rank among everyone evaluated in the same drive so far
  const others = await prisma.attempt.findMany({
    where: {
      state: "EVALUATED",
      percentage: { not: null },
      candidate: { driveId: c.driveId },
    },
    select: { id: true, percentage: true },
  });
  const ranked = denseRank(others, (x) => x.percentage);
  const me = ranked.find((x) => x.id === attemptId);
  const pendingReview = await prisma.attemptQuestion.count({
    where: { attemptId, evalStatus: { in: ["NEEDS_REVIEW", "AI_FAILED"] } },
  });
  const mail = teamResultEmail(brand(s), {
    name: c.fullName,
    candidateCode: c.candidateCode,
    rollNumber: c.rollNumber,
    email: c.email,
    mobile: c.mobile,
    college: c.college,
    course: c.course,
    graduationYear: c.graduationYear,
    experience: experienceText(c.experienceYears),
    drive: c.drive.name,
    role: c.role?.title ?? null,
    totalScore: a.totalScore,
    maxScore: a.maxScore,
    percentage: a.percentage,
    recommendation: a.recommendation,
    sections: (a.sectionScores as SectionScore[] | null) ?? [],
    timeTakenSec: a.timeTakenSec,
    tabSwitches: a.tabSwitchCount,
    submitReason: a.submitReason,
    rank: me ? { rank: me.rank, tied: me.tied, of: ranked.length } : null,
    pendingReview,
    candidateUrl: `${appUrl()}/console/candidates/${c.id}`,
  });
  await sendMail(to, mail, { tag: "team-result" });
}

export async function sendDriveReportMail(driveId: string, to: string[]) {
  const s = await getSettings();
  if (!to.length || !mailConfigured()) return;
  const drive = await prisma.drive.findUnique({
    where: { id: driveId },
    select: { id: true, name: true },
  });
  if (!drive) return;
  const rows = await prisma.candidate.findMany({
    where: { driveId },
    select: {
      fullName: true,
      college: true,
      role: { select: { title: true } },
      attempt: {
        select: {
          id: true,
          state: true,
          percentage: true,
          timeTakenSec: true,
          recommendation: true,
          hrDecision: true,
          tabSwitchCount: true,
          sectionScores: true,
        },
      },
    },
    take: 50000,
  });
  const analytics = driveAnalytics(
    rows.map((c) => ({
      college: c.college,
      role: c.role?.title ?? "Common test",
      state: c.attempt?.state ?? null,
      percentage: c.attempt?.percentage ?? null,
      timeTakenSec: c.attempt?.timeTakenSec ?? null,
      recommendation: c.attempt?.recommendation ?? null,
      hrDecision: c.attempt?.hrDecision ?? null,
      tabSwitchCount: c.attempt?.tabSwitchCount ?? 0,
      sectionScores:
        (c.attempt?.sectionScores as SectionScore[] | null) ?? null,
    })),
  );
  const top = denseRank(rows, (c) =>
    c.attempt?.state === "EVALUATED" ? c.attempt.percentage : null,
  )
    .slice(0, 10)
    .map((c) => ({
      rank: c.rank,
      tied: c.tied,
      name: c.fullName,
      college: c.college,
      role: c.role?.title ?? null,
      percentage: c.attempt?.percentage ?? null,
    }));
  const mail = teamDriveReportEmail(brand(s), {
    drive: drive.name,
    analytics,
    top,
    reportUrl: `${appUrl()}/console/reports/${drive.id}`,
    scoreboardUrl: `${appUrl()}/console/scoreboard?drive=${drive.id}`,
    generatedAt: new Date(),
  });
  await sendMail(to, mail, { tag: "drive-report" });
}

/**
 * Who gets the "New campus drive request" mail (the recruitment team / HR):
 *  1. CAMPUS_REQUEST_NOTIFY_TO in .env — one or more addresses, comma separated (use this to send it to a particular HR mailbox);
 *  2. otherwise the recruitment team e-mails from Admin → Settings (RECRUITMENT_TEAM_EMAILS in .env is their default);
 *  3. otherwise the support e-mail, so a request is never silently left without a mail.
 */
export function campusRequestRecipients(s: AppSettings): string[] {
  const fromEnv = parseEmails(process.env.CAMPUS_REQUEST_NOTIFY_TO);
  if (fromEnv.length) return fromEnv;
  const team = parseEmails(s.teamEmails);
  if (team.length) return team;
  return parseEmails(s.supportEmail);
}

/** New campus drive request: details to the recruitment team, confirmation to the coordinator. */
export async function sendCampusRequestMail(
  requestId: string,
  who: "team" | "coordinator",
) {
  if (!mailConfigured()) return;
  const s = await getSettings();
  const r = await prisma.campusRequest.findUnique({ where: { id: requestId } });
  if (!r) return;
  const data = {
    reference: r.id.slice(-6).toUpperCase(),
    collegeName: r.collegeName,
    city: r.city,
    state: r.state,
    coordinatorName: r.coordinatorName,
    designation: r.designation,
    email: r.email,
    phone: r.phone,
    website: r.website,
    studentsCount: r.studentsCount,
    courses: r.courses,
    graduationYears: r.graduationYears,
    preferredDates: r.preferredDates,
    mode: r.mode,
    rolesInterested: r.rolesInterested,
    message: r.message,
    consoleUrl: `${appUrl()}/console/campus-requests?open=${r.id}`,
  };
  if (who === "team") {
    const to = campusRequestRecipients(s);
    if (!to.length) {
      // Nothing to retry: no HR address is configured anywhere. Say so clearly in the server log.
      console.warn(
        `[mail] campus request ${data.reference} (${r.collegeName}): no HR e-mail is set. Add CAMPUS_REQUEST_NOTIFY_TO in .env, or "Recruitment team e-mails" in Admin → Settings.`,
      );
      return;
    }
    // Reply-To = the coordinator, so HR can answer the college straight from this mail.
    await sendMail(
      to,
      campusRequestTeamEmail(brand(s), data, modeLabel(r.mode)),
      { tag: "campus-request", replyTo: r.email },
    );
  } else {
    await sendMail(
      r.email,
      campusRequestAckEmail(brand(s), data, modeLabel(r.mode)),
      { tag: "campus-request-ack" },
    );
    await prisma.campusRequest.update({
      where: { id: r.id },
      data: { ackMailSentAt: new Date() },
    });
  }
}

// ─── Campus drive is live → coordinator gets the link, dates and roles ─────────

/**
 * Called whenever a drive made from a campus request is opened (or saved while open).
 * Queues one mail per linked request that has not had it yet, timed for the moment registration
 * opens (`startsAt`, or now). Moving the start date queues a new job; the old one sees the new date and skips.
 */
export async function queueCampusDriveLiveMail(driveId: string) {
  await safeEnqueue(async () => {
    const d = await prisma.drive.findUnique({
      where: { id: driveId },
      select: { status: true, startsAt: true, endsAt: true },
    });
    if (!d || d.status !== "OPEN" || (d.endsAt && d.endsAt <= new Date()))
      return;
    const reqs = await prisma.campusRequest.findMany({
      where: { driveId, driveMailSentAt: null },
      select: { id: true },
    });
    const runAt =
      d.startsAt && d.startsAt > new Date() ? d.startsAt : new Date();
    for (const r of reqs) {
      await enqueue(
        "mail.campusDriveLive",
        { requestId: r.id },
        {
          dedupeKey: `mail:campus-live:${r.id}:${Math.floor(runAt.getTime() / 60000)}`,
          runAt,
          maxAttempts: 6,
        },
      );
    }
  });
}

// ─── Campus request not accepted / campus drive cancelled ──────────────────────

type CampusDeclinedJob = {
  to: string;
  coordinatorName: string;
  collegeName: string;
  reference: string;
  kind: "request" | "drive";
  driveName?: string | null;
};

/**
 * Tell the college coordinator that their request was not accepted (status "Not accepted", or the
 * request was deleted before any drive) or that the drive made for them was deleted.
 * The job carries everything it needs, because the request / drive may already be gone.
 */
export async function queueCampusDeclinedMail(p: CampusDeclinedJob) {
  if (!p.to) return;
  await safeEnqueue(() =>
    enqueue("mail.campusDeclined", p, {
      dedupeKey: `mail:campus-declined:${p.kind}:${p.reference}:${p.to.toLowerCase()}`,
      maxAttempts: 6,
    }),
  );
}

export async function sendCampusDeclinedMail(p: CampusDeclinedJob) {
  if (!mailConfigured()) return;
  const s = await getSettings();
  await sendMail(p.to, campusDeclinedEmail(brand(s), p), {
    tag: p.kind === "drive" ? "campus-drive-cancelled" : "campus-request-declined",
  });
}

/** "Send confirmation again" from Campus requests. */
export async function queueCampusAckResend(requestId: string) {
  await enqueue(
    "mail.campusRequest",
    { requestId, who: "coordinator" },
    {
      dedupeKey: `mail:campus:ack:${requestId}:resend:${Date.now()}`,
      maxAttempts: 6,
    },
  );
}

/** "Send drive details again" from Campus requests. */
export async function queueCampusDriveLiveResend(requestId: string) {
  await enqueue(
    "mail.campusDriveLive",
    { requestId, resend: true },
    {
      dedupeKey: `mail:campus-live:${requestId}:resend:${Date.now()}`,
      maxAttempts: 6,
    },
  );
}

export async function sendCampusDriveLiveMail(
  requestId: string,
  resend = false,
) {
  if (!mailConfigured()) return;
  const r = await prisma.campusRequest.findUnique({
    where: { id: requestId },
    select: {
      id: true,
      email: true,
      coordinatorName: true,
      collegeName: true,
      driveMailSentAt: true,
      drive: {
        select: {
          name: true,
          code: true,
          status: true,
          startsAt: true,
          endsAt: true,
          description: true,
          eligibleCourses: true,
          graduationYears: true,
          minExperienceYears: true,
          maxExperienceYears: true,
          assessment: { select: { durationMinutes: true } },
          roles: {
            orderBy: { order: "asc" },
            select: {
              title: true,
              assessment: { select: { durationMinutes: true } },
            },
          },
        },
      },
    },
  });
  const d = r?.drive;
  if (!r || !d || d.status !== "OPEN") return; // drive removed or closed before the mail went out
  if (!resend) {
    if (r.driveMailSentAt) return; // already sent
    if (d.startsAt && d.startsAt.getTime() > Date.now() + 60_000) return; // start moved later: a newer job will send it
  }
  const s = await getSettings();
  const about = d.description
    ? htmlToText(d.description).trim().slice(0, 600)
    : "";
  const exp = experienceRuleText(d.minExperienceYears, d.maxExperienceYears);
  await sendMail(
    r.email,
    campusDriveLiveEmail(brand(s), {
      coordinatorName: r.coordinatorName,
      collegeName: r.collegeName,
      reference: r.id.slice(-6).toUpperCase(),
      driveName: d.name,
      driveUrl: `${appUrl()}/drive/${d.code}`,
      opensAt: d.startsAt,
      closesAt: d.endsAt,
      roles: d.roles.length
        ? d.roles.map((x) => ({
            title: x.title,
            minutes: x.assessment?.durationMinutes ?? null,
          }))
        : d.assessment
          ? [
              {
                title: "Online assessment",
                minutes: d.assessment.durationMinutes,
              },
            ]
          : [],
      courses: d.eligibleCourses,
      years: d.graduationYears,
      experience: exp && !/^any/i.test(exp) ? exp : null,
      about: about || null,
      resend,
    }),
    { tag: "campus-drive-live" },
  );
  await prisma.campusRequest.update({
    where: { id: r.id },
    data: { driveMailSentAt: new Date() },
  });
}
