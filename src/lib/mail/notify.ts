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
import {
  campusRequestAckEmail,
  campusRequestTeamEmail,
  parseEmails,
  registrationEmail,
  submissionEmail,
  teamDriveReportEmail,
  teamResultEmail,
  type Brand,
} from "./templates";

const appUrl = () => (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
const brand = (s: AppSettings): Brand => ({ company: s.companyName, supportName: s.supportName, supportEmail: s.supportEmail, appUrl: appUrl() });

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
  safeEnqueue(() => enqueue("mail.registered", { candidateId }, { dedupeKey: `mail:reg:${candidateId}`, maxAttempts: 6 }));
export const queueSubmissionMail = (attemptId: string) =>
  safeEnqueue(() => enqueue("mail.submitted", { attemptId }, { dedupeKey: `mail:sub:${attemptId}`, maxAttempts: 6 }));
export const queueResultMail = (attemptId: string) =>
  safeEnqueue(() => enqueue("mail.result", { attemptId }, { dedupeKey: `mail:res:${attemptId}`, maxAttempts: 6 }));
/** Two separate jobs, so a retry of one never sends the other twice. */
export const queueCampusRequestMail = (requestId: string) =>
  safeEnqueue(async () => {
    await enqueue("mail.campusRequest", { requestId, who: "team" }, { dedupeKey: `mail:campus:team:${requestId}`, maxAttempts: 6 });
    await enqueue("mail.campusRequest", { requestId, who: "coordinator" }, { dedupeKey: `mail:campus:ack:${requestId}`, maxAttempts: 6 });
  });
/** Drive report to the team. One per drive per minute (double clicks do not send twice). */
export async function queueDriveReportMail(driveId: string, to: string[]) {
  await enqueue("mail.driveReport", { driveId, to }, { dedupeKey: `mail:drive:${driveId}:${Math.floor(Date.now() / 60_000)}`, maxAttempts: 4 });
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
      attempt: { select: { id: true, assessment: { select: { title: true, durationMinutes: true } } } },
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
      candidate: { select: { fullName: true, email: true, candidateCode: true, drive: { select: { name: true } }, role: { select: { title: true } } } },
      _count: { select: { questions: true } },
    },
  });
  if (!a || a.state === "REGISTERED" || a.state === "IN_PROGRESS") return;
  const answered = await prisma.attemptQuestion.count({ where: { attemptId, status: "ANSWERED" } });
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
    where: { state: "EVALUATED", percentage: { not: null }, candidate: { driveId: c.driveId } },
    select: { id: true, percentage: true },
  });
  const ranked = denseRank(others, (x) => x.percentage);
  const me = ranked.find((x) => x.id === attemptId);
  const pendingReview = await prisma.attemptQuestion.count({ where: { attemptId, evalStatus: { in: ["NEEDS_REVIEW", "AI_FAILED"] } } });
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
  const drive = await prisma.drive.findUnique({ where: { id: driveId }, select: { id: true, name: true } });
  if (!drive) return;
  const rows = await prisma.candidate.findMany({
    where: { driveId },
    select: {
      fullName: true,
      college: true,
      role: { select: { title: true } },
      attempt: {
        select: { id: true, state: true, percentage: true, timeTakenSec: true, recommendation: true, hrDecision: true, tabSwitchCount: true, sectionScores: true },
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
      sectionScores: (c.attempt?.sectionScores as SectionScore[] | null) ?? null,
    })),
  );
  const top = denseRank(rows, (c) => (c.attempt?.state === "EVALUATED" ? c.attempt.percentage : null))
    .slice(0, 10)
    .map((c) => ({ rank: c.rank, tied: c.tied, name: c.fullName, college: c.college, role: c.role?.title ?? null, percentage: c.attempt?.percentage ?? null }));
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

/** New campus drive request: details to the recruitment team, confirmation to the coordinator. */
export async function sendCampusRequestMail(requestId: string, who: "team" | "coordinator") {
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
    const team = parseEmails(s.teamEmails);
    if (team.length) await sendMail(team, campusRequestTeamEmail(brand(s), data, modeLabel(r.mode)), { tag: "campus-request" });
  } else {
    await sendMail(r.email, campusRequestAckEmail(brand(s), data, modeLabel(r.mode)), { tag: "campus-request-ack" });
  }
}
