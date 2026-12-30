import { test } from "node:test";
import assert from "node:assert/strict";
import { campusDeclinedEmail, campusDriveLiveEmail, esc, parseEmails, registrationEmail, submissionEmail, teamDriveReportEmail, teamResultEmail } from "../mail/templates";
import { driveAnalytics } from "../drive-analytics";

const b = { company: "Viraaj Ventures", supportName: "Recruitment Team", supportEmail: "hr@example.com", appUrl: "https://x.test" };

test("user text is escaped (no HTML injection through names)", () => {
  assert.equal(esc(`<script>"&'`), "&lt;script&gt;&quot;&amp;&#39;");
  const m = registrationEmail(b, {
    name: "<b>Evil</b> Name",
    candidateCode: "VV26-ABC123",
    rollNumber: "R1",
    drive: "Demo",
    role: "QA",
    test: "QA test",
    durationMinutes: 45,
    driveUrl: "https://x.test/drive/demo",
    tabRule: null,
  });
  assert.ok(!m.html.includes("<b>Evil</b>"));
  assert.match(m.subject, /VV26-ABC123/);
  assert.match(m.text, /Duration: 45 minutes/);
});

test("submission mail never shows marks", () => {
  const m = submissionEmail(b, { name: "Asha", candidateCode: "X", drive: "D", role: null, test: "T", submittedAt: new Date(), timeTakenSec: 125, reason: "TAB_SWITCH", answered: 9, total: 10 });
  assert.match(m.text, /left the test window/);
  assert.match(m.text, /9 of 10/);
  assert.ok(!/score|marks|%/i.test(m.text.replace(/Submitted at.*\n/, "")));
});

test("team result mail lists section marks and rank", () => {
  const m = teamResultEmail(b, {
    name: "Asha",
    candidateCode: "X",
    rollNumber: "R",
    email: "a@x.com",
    mobile: "9876543210",
    college: "IIT",
    course: "B.Tech",
    graduationYear: 2026,
    experience: "Fresher",
    drive: "D",
    role: "Dev",
    totalScore: 16,
    maxScore: 20,
    percentage: 80,
    recommendation: "QUALIFIED",
    sections: [{ sectionId: "s", title: "Aptitude", obtained: 8, max: 10, percentage: 80, weightage: 0, minPercentage: null, passed: true }],
    timeTakenSec: 900,
    tabSwitches: 0,
    submitReason: "CANDIDATE",
    rank: { rank: 1, of: 12, tied: true },
    pendingReview: 0,
    candidateUrl: "https://x.test/console/candidates/1",
  });
  assert.match(m.subject, /80\.0%/);
  assert.match(m.text, /Aptitude: 8 \/ 10/);
  assert.match(m.text, /Rank in drive: 1 of 12/);
});

test("drive report mail renders with an empty drive", () => {
  const m = teamDriveReportEmail(b, { drive: "Empty", analytics: driveAnalytics([]), top: [], reportUrl: "u", scoreboardUrl: "s", generatedAt: new Date() });
  assert.match(m.subject, /0 completed/);
});

test("team e-mail list: split, lowercase, dedupe, drop junk", () => {
  assert.deepEqual(parseEmails("HR@X.com, hr@x.com; lead@y.in  nope, a@b"), ["hr@x.com", "lead@y.in"]);
});

test("campus request mails: team gets contact + message, coordinator gets reference", async () => {
  const { campusRequestAckEmail, campusRequestTeamEmail } = await import("../mail/templates");
  const d = {
    reference: "AB12CD",
    collegeName: "Quantum University",
    city: "Roorkee",
    state: "Uttarakhand",
    coordinatorName: "Dr. Anita Sharma",
    designation: "TPO",
    email: "tpo@q.ac.in",
    phone: "9876543210",
    website: null,
    studentsCount: 250,
    courses: "B.Tech CSE",
    graduationYears: "2027",
    preferredDates: null,
    mode: "EITHER",
    rolesInterested: null,
    message: "<script>x</script>",
    consoleUrl: "https://x.test/console/campus-requests",
  };
  const team = campusRequestTeamEmail(b, d, "Either is fine");
  assert.match(team.subject, /Quantum University, Roorkee \(250 students\)/);
  assert.match(team.text, /9876543210/);
  assert.ok(!team.html.includes("<script>"));
  const ack = campusRequestAckEmail(b, d, "Either is fine");
  assert.match(ack.subject, /ref AB12CD/);
  assert.match(ack.text, /Dear Anita/);
  assert.ok(!ack.text.includes("9876543210"), "coordinator's own phone is not repeated back");
});

test("campus drive live mail: link, dates, roles, forwardable message, and HTML is escaped", () => {
  const m = campusDriveLiveEmail(b, {
    coordinatorName: "Dr. Neha <Rao>",
    collegeName: "Quantum University",
    reference: "AB12CD",
    driveName: "Quantum University Drive 2027",
    driveUrl: "https://x.test/drive/quantum-2027",
    opensAt: null,
    closesAt: new Date("2027-01-15T12:30:00Z"),
    roles: [{ title: "QA Engineer", minutes: 45 }, { title: "Full-stack Developer", minutes: null }],
    courses: ["B.Tech", "MCA"],
    years: [2026, 2027],
    experience: null,
    about: "On campus hiring",
  });
  assert.match(m.subject, /Registrations open — Viraaj Ventures campus drive at Quantum University/);
  assert.match(m.html, /https:\/\/x\.test\/drive\/quantum-2027/);
  assert.match(m.html, /Dear Neha/);
  assert.doesNotMatch(m.html, /<Rao>/);
  assert.match(m.html, /QA Engineer/);
  assert.match(m.html, /Online test · 45 min/);
  assert.match(m.text, /Register and take the online test here: https:\/\/x\.test\/drive\/quantum-2027/);
  assert.match(m.text, /Register before: 15 Jan 2027/);
  assert.match(m.text, /Courses: B\.Tech, MCA/);
  const again = campusDriveLiveEmail(b, { ...{ coordinatorName: "A", collegeName: "C", reference: "R", driveName: "D", driveUrl: "u", opensAt: null, closesAt: null, roles: [], courses: [], years: [], experience: null, about: null }, resend: true });
  assert.match(again.subject, /^Drive details/);
  assert.match(again.text, /Courses: All courses/);
});

test("campus request not accepted / drive cancelled e-mails", () => {
  const base = { coordinatorName: "Dr. Neha Sharma", collegeName: "Quantum <University>", reference: "AB12CD" };
  const no = campusDeclinedEmail(b, { ...base, kind: "request" });
  assert.match(no.subject, /not accepted/i);
  assert.match(no.subject, /AB12CD/);
  assert.match(no.html, /Dear Neha/);
  assert.match(no.html, /Quantum &lt;University&gt;/); // escaped
  assert.match(no.text, /has not been accepted/);
  const cancelled = campusDeclinedEmail(b, { ...base, kind: "drive", driveName: "Quantum Campus Drive 2027" });
  assert.match(cancelled.subject, /cancelled/i);
  assert.match(cancelled.html, /Quantum Campus Drive 2027/);
  assert.match(cancelled.text, /registration link no longer works/);
});
