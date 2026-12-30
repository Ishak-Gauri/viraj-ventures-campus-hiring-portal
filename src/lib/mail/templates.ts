// E-mail templates: subject + HTML + plain text. Pure functions (no database), so they are tested.
// HTML uses inline styles and tables only — that is what Gmail / Outlook render reliably.
import type { DriveAnalytics } from "../drive-analytics";
import type { SectionScore } from "../types";

export interface Mail {
  subject: string;
  html: string;
  text: string;
}

export interface Brand {
  company: string;
  supportName: string;
  supportEmail: string;
  appUrl: string;
}

const INK = "#0b0b0c";
const GOLD = "#d4b987";
const MUTED = "#64748b";

export function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const fmtDate = (d: Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(d) + " IST" : "—";
const fmtPct = (n: number | null | undefined) => (n == null ? "—" : `${n.toFixed(1)}%`);
const fmtMin = (sec: number | null | undefined) => {
  if (sec == null) return "—";
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m ? `${m} min ${s} s` : `${s} s`;
};
const words = (s: string | null | undefined) => (s ? s.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "—");

function layout(b: Brand, opts: { preheader: string; title: string; body: string }): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(opts.title)}</title></head>
<body style="margin:0;padding:0;background:#f4f1ea;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a">
<span style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(opts.preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f1ea;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 18px rgba(0,0,0,.06)">
<tr><td style="background:${INK};padding:22px 28px">
<div style="font-size:11px;letter-spacing:3px;text-transform:uppercase;color:${GOLD};font-weight:700">${esc(b.company)} · Campus Recruitment</div>
<div style="margin-top:6px;font-size:22px;font-weight:700;color:#ffffff">${esc(opts.title)}</div>
</td></tr>
<tr><td style="padding:26px 28px;font-size:14px;line-height:1.6">${opts.body}</td></tr>
<tr><td style="padding:16px 28px 22px;border-top:1px solid #eee;font-size:12px;color:${MUTED}">
${esc(b.supportName)}${b.supportEmail ? ` · <a href="mailto:${esc(b.supportEmail)}" style="color:${MUTED}">${esc(b.supportEmail)}</a>` : ""}<br>
This is an automated message from ${esc(b.company)}.
</td></tr></table></td></tr></table></body></html>`;
}

function kv(rows: [string, string][]): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:14px 0;border:1px solid #eee;border-radius:10px;border-collapse:separate;overflow:hidden">${rows
    .map(
      ([k, v], i) =>
        `<tr style="background:${i % 2 ? "#fafafa" : "#ffffff"}"><td style="padding:9px 14px;color:${MUTED};width:42%;font-size:13px">${esc(k)}</td><td style="padding:9px 14px;font-weight:600;font-size:13px">${esc(v)}</td></tr>`,
    )
    .join("")}</table>`;
}

function button(href: string, label: string): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:18px 0"><tr><td style="background:${INK};border-radius:10px">
<a href="${esc(href)}" style="display:inline-block;padding:12px 22px;color:${GOLD};font-weight:700;text-decoration:none;font-size:14px">${esc(label)}</a></td></tr></table>`;
}

function note(text: string, color = "#92400e", bg = "#fffbeb", border = "#fcd34d"): string {
  return `<div style="margin:14px 0;padding:12px 14px;background:${bg};border:1px solid ${border};border-radius:10px;color:${color};font-size:13px">${text}</div>`;
}

const textBlock = (lines: (string | false | null | undefined)[]) => lines.filter((l) => l !== false && l != null).join("\n");

// ─── Candidate: registration confirmed ───────────────────────────────────────

export interface RegistrationData {
  name: string;
  candidateCode: string | null;
  rollNumber: string;
  drive: string;
  role: string | null;
  test: string;
  durationMinutes: number;
  driveUrl: string;
  tabRule: string | null;
}

export function registrationEmail(b: Brand, d: RegistrationData): Mail {
  const first = d.name.split(" ")[0];
  const rows: [string, string][] = [
    ["Candidate ID", d.candidateCode ?? "—"],
    ["Roll number", d.rollNumber],
    ["Drive", d.drive],
    ...(d.role ? ([["Job role", d.role]] as [string, string][]) : []),
    ["Test", d.test],
    ["Duration", `${d.durationMinutes} minutes`],
  ];
  const subject = `Registration confirmed — ${d.drive}${d.candidateCode ? ` (ID ${d.candidateCode})` : ""}`;
  const body = `<p>Hi ${esc(first)},</p>
<p>You are registered for <b>${esc(d.drive)}</b>. Keep this e-mail — your Candidate ID identifies you to the recruitment team.</p>
${kv(rows)}
${note(`<b>Before you start:</b> use a laptop or desktop with a stable internet connection. The timer starts when you click <b>Start assessment</b> and does not pause.${d.tabRule ? `<br><b>${esc(d.tabRule)}</b>` : ""}`)}
<p>If you closed the page, open the drive link and use <b>Continue</b> with your roll number and e-mail.</p>
${button(d.driveUrl, "Open the drive page")}
<p style="color:${MUTED};font-size:12px">Each candidate gets one attempt. Do not share your details with anyone.</p>`;
  const text = textBlock([
    `Hi ${first},`,
    "",
    `You are registered for ${d.drive}.`,
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    "The timer starts when you click Start assessment and does not pause.",
    d.tabRule,
    "",
    `Drive page: ${d.driveUrl}`,
    "",
    `${b.supportName}${b.supportEmail ? ` <${b.supportEmail}>` : ""}`,
  ]);
  return { subject, html: layout(b, { preheader: `Your Candidate ID is ${d.candidateCode ?? "—"}`, title: "Registration confirmed", body }), text };
}

// ─── Candidate: test submitted ───────────────────────────────────────────────

export interface SubmissionData {
  name: string;
  candidateCode: string | null;
  drive: string;
  role: string | null;
  test: string;
  submittedAt: Date | null;
  timeTakenSec: number | null;
  reason: string | null; // CANDIDATE | TIMER_CLIENT | TIMER_SERVER | TAB_SWITCH
  answered: number;
  total: number;
}

const REASON: Record<string, string> = {
  CANDIDATE: "Submitted by you",
  TIMER_CLIENT: "Submitted automatically when time ran out",
  TIMER_SERVER: "Submitted automatically when time ran out",
  TAB_SWITCH: "Submitted automatically because you left the test window",
};

export function submissionEmail(b: Brand, d: SubmissionData): Mail {
  const first = d.name.split(" ")[0];
  const rows: [string, string][] = [
    ["Candidate ID", d.candidateCode ?? "—"],
    ["Drive", d.drive],
    ...(d.role ? ([["Job role", d.role]] as [string, string][]) : []),
    ["Test", d.test],
    ["Submitted at", fmtDate(d.submittedAt)],
    ["Time taken", fmtMin(d.timeTakenSec)],
    ["Questions answered", `${d.answered} of ${d.total}`],
    ["How it was submitted", REASON[d.reason ?? ""] ?? "Submitted"],
  ];
  const body = `<p>Hi ${esc(first)},</p>
<p>Your test for <b>${esc(d.drive)}</b> has been received. Thank you for taking part.</p>
${kv(rows)}
${note("Your answers are now being evaluated. The recruitment team will contact shortlisted candidates. You do not need to do anything else.", "#065f46", "#ecfdf5", "#6ee7b7")}`;
  const text = textBlock([`Hi ${first},`, "", `Your test for ${d.drive} has been received.`, ...rows.map(([k, v]) => `${k}: ${v}`), "", "The recruitment team will contact shortlisted candidates."]);
  return { subject: `Test submitted — ${d.drive}`, html: layout(b, { preheader: "We have received your answers.", title: "Test submitted", body }), text };
}

// ─── Recruitment team: one candidate's result ────────────────────────────────

export interface ResultData {
  name: string;
  candidateCode: string | null;
  rollNumber: string;
  email: string;
  mobile: string;
  college: string;
  course: string;
  graduationYear: number;
  experience: string;
  drive: string;
  role: string | null;
  totalScore: number | null;
  maxScore: number | null;
  percentage: number | null;
  recommendation: string | null;
  sections: SectionScore[];
  timeTakenSec: number | null;
  tabSwitches: number;
  submitReason: string | null;
  rank: { rank: number; of: number; tied: boolean } | null;
  pendingReview: number;
  candidateUrl: string;
}

export function teamResultEmail(b: Brand, d: ResultData): Mail {
  const rows: [string, string][] = [
    ["Candidate ID", d.candidateCode ?? "—"],
    ["Roll number", d.rollNumber],
    ["College", d.college],
    ["Course / passing year", `${d.course} · ${d.graduationYear}`],
    ["Experience", d.experience],
    ["E-mail / mobile", `${d.email} · ${d.mobile}`],
    ["Drive", d.drive],
    ...(d.role ? ([["Job role", d.role]] as [string, string][]) : []),
    ["Score", `${d.totalScore ?? "—"} / ${d.maxScore ?? "—"} (${fmtPct(d.percentage)})`],
    ["Rank in drive", d.rank ? `${d.rank.rank} of ${d.rank.of}` : "—"],
    ["Time taken", fmtMin(d.timeTakenSec)],
    ["Left the test window", String(d.tabSwitches)],
    ["Submitted", REASON[d.submitReason ?? ""] ?? "—"],
  ];
  const secRows = d.sections
    .map(
      (s) =>
        `<tr><td style="padding:8px 12px;border-top:1px solid #eee">${esc(s.title)}</td><td style="padding:8px 12px;border-top:1px solid #eee;text-align:right">${esc(
          `${s.obtained} / ${s.max}`,
        )}</td><td style="padding:8px 12px;border-top:1px solid #eee;text-align:right;color:${s.passed ? "#065f46" : "#b91c1c"};font-weight:600">${esc(fmtPct(s.percentage))}</td></tr>`,
    )
    .join("");
  const body = `<p><b>${esc(d.name)}</b> has finished the test.</p>
${kv(rows)}
${
  d.sections.length
    ? `<p style="margin:18px 0 6px;font-weight:700">Section-wise marks</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #eee;border-radius:10px;border-collapse:separate;font-size:13px">
<tr style="background:#f8fafc"><th align="left" style="padding:8px 12px">Section</th><th align="right" style="padding:8px 12px">Marks</th><th align="right" style="padding:8px 12px">%</th></tr>${secRows}</table>`
    : ""
}
${d.pendingReview ? note(`${d.pendingReview} written answer(s) are waiting in the review queue — the score may change after review.`) : ""}
${button(d.candidateUrl, "Open candidate in the console")}`;
  const text = textBlock([
    `${d.name} has finished the test.`,
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    ...d.sections.map((s) => `${s.title}: ${s.obtained} / ${s.max} (${fmtPct(s.percentage)})`),
    d.pendingReview ? `${d.pendingReview} written answer(s) waiting for review.` : null,
    "",
    d.candidateUrl,
  ]);
  return {
    subject: `Result: ${d.name} — ${fmtPct(d.percentage)} · ${d.drive}${d.role ? ` · ${d.role}` : ""}`,
    html: layout(b, { preheader: `${d.name}: ${fmtPct(d.percentage)}`, title: "Candidate result", body }),
    text,
  };
}

// ─── Recruitment team: whole-drive analytics ─────────────────────────────────

export interface DriveReportData {
  drive: string;
  analytics: DriveAnalytics;
  top: { rank: number; tied: boolean; name: string; college: string; role: string | null; percentage: number | null }[];
  reportUrl: string;
  scoreboardUrl: string;
  generatedAt: Date;
}

export function teamDriveReportEmail(b: Brand, d: DriveReportData): Mail {
  const A = d.analytics;
  const stat = (label: string, value: string) =>
    `<td style="padding:12px;border:1px solid #eee;border-radius:10px;text-align:center;width:25%"><div style="font-size:11px;color:${MUTED};text-transform:uppercase;letter-spacing:1px">${esc(
      label,
    )}</div><div style="font-size:20px;font-weight:700;margin-top:2px">${esc(value)}</div></td>`;
  const table = (head: string[], rows: string[][]) =>
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #eee;border-radius:10px;border-collapse:separate;font-size:13px;margin:6px 0 16px">
<tr style="background:#f8fafc">${head.map((h, i) => `<th align="${i ? "right" : "left"}" style="padding:8px 12px">${esc(h)}</th>`).join("")}</tr>
${rows.map((r) => `<tr>${r.map((c, i) => `<td align="${i ? "right" : "left"}" style="padding:8px 12px;border-top:1px solid #eee">${esc(c)}</td>`).join("")}</tr>`).join("")}</table>`;
  const h = (t: string) => `<p style="margin:18px 0 4px;font-weight:700">${esc(t)}</p>`;
  const maxBucket = Math.max(1, ...A.buckets.map((x) => x.count));
  const bars = A.buckets
    .map(
      (x) =>
        `<tr><td style="padding:3px 8px;font-size:12px;color:${MUTED};white-space:nowrap">${esc(x.label)}</td><td style="padding:3px 8px;width:100%"><div style="background:${GOLD};height:12px;border-radius:6px;width:${Math.round(
          (x.count / maxBucket) * 100,
        )}%;min-width:${x.count ? 4 : 0}px"></div></td><td style="padding:3px 8px;font-size:12px;text-align:right">${x.count}</td></tr>`,
    )
    .join("");
  const body = `<p>Report for <b>${esc(d.drive)}</b> as of ${esc(fmtDate(d.generatedAt))}.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="6" style="margin:10px 0"><tr>
${stat("Registered", String(A.registered))}${stat("Completed", String(A.completed))}${stat("Average", fmtPct(A.avgPct))}${stat("Top score", fmtPct(A.topPct))}
</tr></table>
${kv([
  ["Started the test", String(A.started)],
  ["Evaluated", String(A.evaluated)],
  ["Completion rate", fmtPct(A.completionRate)],
  ["Median score", fmtPct(A.medianPct)],
  ["Average time", fmtMin(A.avgTimeSec)],
  ["Left the test window", `${A.tabSwitchers} candidate(s)`],
])}
${d.top.length ? h("Top candidates") + table(["Rank", "Name", "College", "Score"], d.top.map((t) => [String(t.rank), `${t.name}${t.role ? ` · ${t.role}` : ""}`, t.college, fmtPct(t.percentage)])) : ""}
${A.sections.length ? h("Sections") + table(["Section", "Avg marks", "Avg %", "Below cut-off"], A.sections.map((s) => [s.title, s.avgObtained == null ? "—" : `${Math.round(s.avgObtained * 10) / 10} / ${s.max ?? "—"}`, fmtPct(s.avgPct), String(s.belowCutoff)])) : ""}
${h("Score distribution")}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${bars}</table>
${A.roles.length > 1 ? h("By job role") + table(["Role", "Registered", "Completed", "Avg %", "Qualified"], A.roles.map((r) => [r.name, String(r.registered), String(r.completed), fmtPct(r.avgPct), String(r.qualified)])) : ""}
${A.colleges.length ? h("By college (top 15)") + table(["College", "Registered", "Completed", "Avg %", "Qualified"], A.colleges.slice(0, 15).map((c) => [c.name, String(c.registered), String(c.completed), fmtPct(c.avgPct), String(c.qualified)])) : ""}
${button(d.scoreboardUrl, "Open the scoreboard")}
<p style="font-size:12px;color:${MUTED}">Full details: <a href="${esc(d.reportUrl)}" style="color:${MUTED}">drive report</a> · download the Excel there for every candidate.</p>`;
  const text = textBlock([
    `Report for ${d.drive} (${fmtDate(d.generatedAt)})`,
    `Registered ${A.registered} · Completed ${A.completed} · Evaluated ${A.evaluated}`,
    `Average ${fmtPct(A.avgPct)} · Median ${fmtPct(A.medianPct)} · Top ${fmtPct(A.topPct)}`,
    "",
    "Top candidates:",
    ...d.top.map((t) => `${t.rank}. ${t.name} — ${t.college} — ${fmtPct(t.percentage)}`),
    "",
    "Sections:",
    ...A.sections.map((s) => `${s.title}: avg ${fmtPct(s.avgPct)}, ${s.belowCutoff} below cut-off`),
    "",
    `Scoreboard: ${d.scoreboardUrl}`,
    `Report: ${d.reportUrl}`,
  ]);
  return {
    subject: `Drive report — ${d.drive}: ${A.completed} completed, average ${fmtPct(A.avgPct)}`,
    html: layout(b, { preheader: `${A.registered} registered, ${A.completed} completed, top ${fmtPct(A.topPct)}`, title: "Drive report", body }),
    text,
  };
}

/** Split "a@x.com, b@y.com; c@z.com" into valid unique addresses. */
export function parseEmails(s: string | null | undefined): string[] {
  return [
    ...new Set(
      String(s ?? "")
        .split(/[\s,;]+/)
        .map((x) => x.trim().toLowerCase())
        .filter((x) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(x)),
    ),
  ].slice(0, 20);
}

// ─── Campus drive request (college placement coordinator) ───────────────────

export interface CampusRequestData {
  reference: string;
  collegeName: string;
  city: string;
  state: string;
  coordinatorName: string;
  designation: string;
  email: string;
  phone: string;
  website: string | null;
  studentsCount: number;
  courses: string;
  graduationYears: string;
  preferredDates: string | null;
  mode: string;
  rolesInterested: string | null;
  message: string | null;
  consoleUrl: string;
}

function campusRows(d: CampusRequestData, modeText: string): [string, string][] {
  return [
    ["College", `${d.collegeName}, ${d.city}, ${d.state}`],
    ...(d.website ? ([["Website", d.website]] as [string, string][]) : []),
    ["Coordinator", `${d.coordinatorName} (${d.designation})`],
    ["E-mail / mobile", `${d.email} · ${d.phone}`],
    ["Eligible students", String(d.studentsCount)],
    ["Courses", d.courses],
    ["Passing-out year(s)", d.graduationYears],
    ["Preferred dates", d.preferredDates ?? "—"],
    ["Drive mode", modeText],
    ["Roles of interest", d.rolesInterested ?? "—"],
  ];
}

/** To the recruitment team: a new request to follow up. */
export function campusRequestTeamEmail(b: Brand, d: CampusRequestData, modeText: string): Mail {
  const rows = campusRows(d, modeText);
  const body = `<p>A placement coordinator has asked for a campus drive.</p>
${kv([["Reference", d.reference], ...rows])}
${d.message ? `<p style="margin:14px 0 4px;font-weight:700">Message</p><div style="padding:12px 14px;background:#fafafa;border:1px solid #eee;border-radius:10px;white-space:pre-line">${esc(d.message)}</div>` : ""}
${note(`Please contact <b>${esc(d.coordinatorName)}</b> within 2 working days — the coordinator was told to expect that.`)}
${button(d.consoleUrl, "Open in Campus requests")}`;
  return {
    subject: `New campus drive request — ${d.collegeName}, ${d.city} (${d.studentsCount} students)`,
    html: layout(b, { preheader: `${d.coordinatorName}, ${d.designation} · ${d.phone}`, title: "New campus drive request", body }),
    text: textBlock([`New campus drive request (ref ${d.reference})`, ...rows.map(([k, v]) => `${k}: ${v}`), d.message ? `\nMessage:\n${d.message}` : null, "", d.consoleUrl]),
  };
}

/** To the coordinator: we got it, here is who will call. */
export function campusRequestAckEmail(b: Brand, d: CampusRequestData, modeText: string): Mail {
  const first = d.coordinatorName.replace(/^(dr|prof|mr|mrs|ms)\.?\s+/i, "").split(" ")[0];
  const rows = campusRows(d, modeText).filter(([k]) => k !== "E-mail / mobile");
  const body = `<p>Dear ${esc(first)},</p>
<p>Thank you for inviting <b>${esc(b.company)}</b> to <b>${esc(d.collegeName)}</b>. We have received your campus drive request.</p>
${kv([["Reference", d.reference], ...rows])}
${note("Our recruitment team will contact you within 2 working days to confirm the dates and share the drive link for your students.", "#065f46", "#ecfdf5", "#6ee7b7")}
<p>If anything changes, simply reply to this e-mail${b.supportEmail ? ` or write to <a href="mailto:${esc(b.supportEmail)}">${esc(b.supportEmail)}</a>` : ""}.</p>`;
  return {
    subject: `Campus drive request received — ${d.collegeName} (ref ${d.reference})`,
    html: layout(b, { preheader: "We will contact you within 2 working days.", title: "Request received", body }),
    text: textBlock([`Dear ${first},`, "", `We have received your campus drive request for ${d.collegeName}.`, `Reference: ${d.reference}`, ...rows.map(([k, v]) => `${k}: ${v}`), "", "Our recruitment team will contact you within 2 working days."]),
  };
}

// ─── Campus request not accepted / campus drive cancelled (to the coordinator) ─

export interface CampusDeclinedData {
  coordinatorName: string;
  collegeName: string;
  reference: string;
  /** request = the request was not accepted; drive = a drive that was set up for the college is cancelled. */
  kind: "request" | "drive";
  driveName?: string | null;
}

export function campusDeclinedEmail(b: Brand, d: CampusDeclinedData): Mail {
  const first = d.coordinatorName.replace(/^(dr|prof|mr|mrs|ms)\.?\s+/i, "").split(" ")[0];
  const contact = b.supportEmail ? ` or write to <a href="mailto:${esc(b.supportEmail)}">${esc(b.supportEmail)}</a>` : "";
  const isDrive = d.kind === "drive";
  const body = isDrive
    ? `<p>Dear ${esc(first)},</p>
<p>We are writing to let you know that the <b>${esc(b.company)}</b> campus drive${d.driveName ? ` <b>${esc(d.driveName)}</b>` : ""} for <b>${esc(d.collegeName)}</b> has been <b>cancelled</b>.</p>
${kv([["Reference", d.reference], ["College", d.collegeName], ...(d.driveName ? ([["Drive", d.driveName]] as [string, string][]) : [])])}
${note("The student registration link we shared earlier no longer works. Please let your students know so they do not try to register.")}
<p>We are sorry for the inconvenience. If you have any questions, simply reply to this e-mail${contact}.</p>`
    : `<p>Dear ${esc(first)},</p>
<p>Thank you for inviting <b>${esc(b.company)}</b> to <b>${esc(d.collegeName)}</b>. After reviewing your campus drive request, we are unable to take it up at this time, so <b>your request has not been accepted</b>.</p>
${kv([["Reference", d.reference], ["College", d.collegeName], ["Status", "Not accepted"]])}
<p>This is not a reflection on your students. Our hiring needs change through the year, and you are welcome to send a new request later.</p>
<p>If you have any questions, simply reply to this e-mail${contact}.</p>`;
  const title = isDrive ? "Campus drive cancelled" : "Campus drive request not accepted";
  return {
    subject: isDrive
      ? `Campus drive cancelled — ${b.company} at ${d.collegeName} (ref ${d.reference})`
      : `Your campus drive request was not accepted — ${d.collegeName} (ref ${d.reference})`,
    html: layout(b, {
      preheader: isDrive ? "The student registration link no longer works." : "We are unable to take up your request at this time.",
      title,
      body,
    }),
    text: textBlock([
      `Dear ${first},`,
      "",
      isDrive
        ? `The ${b.company} campus drive${d.driveName ? ` "${d.driveName}"` : ""} for ${d.collegeName} has been cancelled. The student registration link no longer works — please let your students know.`
        : `Thank you for inviting ${b.company} to ${d.collegeName}. After reviewing your campus drive request, we are unable to take it up at this time, so your request has not been accepted. You are welcome to send a new request later.`,
      "",
      `Reference: ${d.reference}`,
      b.supportEmail ? `Questions: reply to this e-mail or write to ${b.supportEmail}` : "Questions: reply to this e-mail.",
    ]),
  };
}

// ─── Campus drive is live (to the college coordinator) ──────────────────────

export interface CampusDriveLiveData {
  coordinatorName: string;
  collegeName: string;
  reference: string;
  driveName: string;
  driveUrl: string;
  opensAt: Date | null;
  closesAt: Date | null;
  roles: { title: string; minutes: number | null }[];
  courses: string[];
  years: number[];
  experience: string | null;
  about: string | null;
  resend?: boolean;
}

/** Ready-to-forward text for the students' WhatsApp group / notice board. */
export function campusStudentMessage(b: Brand, d: CampusDriveLiveData): string {
  return [
    `${b.company} campus drive — ${d.collegeName}`,
    d.roles.length ? `Roles: ${d.roles.map((r) => r.title).join(", ")}` : null,
    d.closesAt ? `Register before: ${fmtDate(d.closesAt)}` : null,
    `Register and take the online test here: ${d.driveUrl}`,
    "Use a laptop or desktop with a stable internet connection.",
  ]
    .filter(Boolean)
    .join("\n");
}

export function campusDriveLiveEmail(b: Brand, d: CampusDriveLiveData): Mail {
  const first = d.coordinatorName.replace(/^(dr|prof|mr|mrs|ms)\.?\s+/i, "").split(" ")[0];
  const rows: [string, string][] = [
    ["Reference", d.reference],
    ["Drive", d.driveName],
    ["Registration opens", d.opensAt ? fmtDate(d.opensAt) : "Now"],
    ["Registration closes", d.closesAt ? fmtDate(d.closesAt) : "Until we close it"],
    ["Courses", d.courses.length ? d.courses.join(", ") : "All courses"],
    ["Passing-out year(s)", d.years.length ? d.years.join(", ") : "Any year"],
    ...(d.experience ? ([["Experience", d.experience]] as [string, string][]) : []),
  ];
  const roleRows: [string, string][] = d.roles.map((r) => [r.title, r.minutes ? `Online test · ${r.minutes} min` : "Online test"]);
  const msg = campusStudentMessage(b, d);
  const body = `<p>Dear ${esc(first)},</p>
<p>${d.resend ? "As requested, here again are the details of" : "Good news — registrations are now open for"} the <b>${esc(b.company)}</b> campus drive at <b>${esc(d.collegeName)}</b>. Please share the link below with your eligible students.</p>
${button(d.driveUrl, "Open the student registration page")}
<p style="margin:0 0 4px;font-size:13px;color:${MUTED}">Student link (copy and share)</p>
<div style="padding:10px 14px;background:#fafafa;border:1px solid #eee;border-radius:10px;font-family:Consolas,Menlo,monospace;font-size:13px;word-break:break-all"><a href="${esc(d.driveUrl)}" style="color:#0f172a">${esc(d.driveUrl)}</a></div>
${kv(rows)}
${roleRows.length ? `<p style="margin:16px 0 4px;font-weight:700">Job roles</p>${kv(roleRows)}` : ""}
${d.about ? `<p style="margin:16px 0 4px;font-weight:700">About this drive</p><div style="padding:12px 14px;background:#fafafa;border:1px solid #eee;border-radius:10px;white-space:pre-line;font-size:13px">${esc(d.about)}</div>` : ""}
<p style="margin:16px 0 4px;font-weight:700">How students take part</p>
<ol style="margin:0 0 0 18px;padding:0;font-size:13px">
<li>Open the link and register with their details${d.roles.length > 1 ? " and pick a job role" : ""}.</li>
<li>Take the online test on a laptop or desktop with a stable internet connection.</li>
<li>They get an e-mail after registering and after submitting the test.</li>
</ol>
<p style="margin:16px 0 4px;font-weight:700">Message you can forward to students</p>
<div style="padding:12px 14px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;white-space:pre-line;font-size:13px">${esc(msg)}</div>
${note("Need a change in dates or roles? Simply reply to this e-mail.", "#065f46", "#ecfdf5", "#6ee7b7")}`;
  return {
    subject: `${d.resend ? "Drive details" : "Registrations open"} — ${b.company} campus drive at ${d.collegeName}`,
    html: layout(b, { preheader: `Share this link with your students: ${d.driveUrl}`, title: d.resend ? "Your campus drive details" : "Your campus drive is live", body }),
    text: textBlock([
      `Dear ${first},`,
      "",
      `Registrations are open for the ${b.company} campus drive at ${d.collegeName}. Please share this link with your eligible students:`,
      d.driveUrl,
      "",
      ...rows.map(([k, v]) => `${k}: ${v}`),
      roleRows.length ? `\nJob roles:\n${roleRows.map(([k, v]) => `- ${k} (${v})`).join("\n")}` : null,
      d.about ? `\nAbout this drive:\n${d.about}` : null,
      "\nMessage you can forward to students:",
      msg,
    ]),
  };
}
