import ExcelJS from "exceljs";
import { experienceText } from "@/lib/experience-levels";
import { prisma } from "@/lib/db";
import { staffOrResponse } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { candidateOrder, candidateWhere } from "@/lib/candidate-filters";
import { filtersFrom } from "@/lib/candidate-selection";
import { getSettings } from "@/lib/settings";
import type { SectionScore } from "@/lib/types";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const INK = "FF0B0B0C";
const GOLD = "FFD4AF37";
const DECISION_FILL: Record<string, string> = {
  SELECTED: "FFD1FAE5",
  CONDITIONALLY_SELECTED: "FFFEF3C7",
  ON_HOLD: "FFE0F2FE",
  REJECTED: "FFFEE2E2",
  UNDECIDED: "FFF1F5F9",
};
const label = (s: string | null | undefined) => (s ? s.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "");

/** Full Excel workbook for HR: summary + one sheet per decision, every detail per candidate. */
export async function GET(req: Request) {
  const user = await staffOrResponse("candidates.export");
  if (user instanceof Response) return user;

  const url = new URL(req.url);
  // "Select all matching" sends the page filters instead of ids.
  const all = url.searchParams.get("allMatching") === "1";
  const ids = all ? [] : url.searchParams.getAll("ids").filter(Boolean).slice(0, 5000);
  const params = filtersFrom((k) => url.searchParams.get(k));
  const settings = await getSettings();
  const rows = await prisma.candidate.findMany({
    where: ids.length ? { id: { in: ids } } : candidateWhere(params),
    orderBy: candidateOrder(params.sort),
    take: 50000,
    include: {
      drive: { select: { name: true } },
      role: { select: { title: true } },
      attempt: {
        include: {
          assessment: { select: { title: true } },
          hrDecider: { select: { name: true } },
          notes: { orderBy: { createdAt: "desc" }, take: 1, select: { body: true } },
        },
      },
    },
  });

  // Every section title that appears → one "% column" each
  const sectionTitles = [...new Set(rows.flatMap((c) => ((c.attempt?.sectionScores as SectionScore[] | null) ?? []).map((s) => s.title)))];

  const columns: Partial<ExcelJS.Column>[] = [
    { header: "S.No", key: "sno", width: 6 },
    { header: "Candidate ID", key: "cid", width: 15 },
    { header: "Full name", key: "name", width: 24 },
    { header: "Roll number", key: "roll", width: 16 },
    { header: "Email", key: "email", width: 28 },
    { header: "Mobile", key: "mobile", width: 15 },
    { header: "College", key: "college", width: 28 },
    { header: "Course", key: "course", width: 14 },
    { header: "Specialization", key: "spec", width: 18 },
    { header: "Graduation year", key: "grad", width: 10 },
    { header: "Experience", key: "exp", width: 12 },
    { header: "Drive", key: "drive", width: 24 },
    { header: "Job role", key: "role", width: 20 },
    { header: "Assessment", key: "assessment", width: 26 },
    { header: "Test status", key: "state", width: 13 },
    { header: "Registered at", key: "registered", width: 18 },
    { header: "Started at", key: "started", width: 18 },
    { header: "Submitted at", key: "submitted", width: 18 },
    { header: "Time taken (min)", key: "time", width: 10 },
    { header: "Submitted by", key: "reason", width: 14 },
    { header: "Tab switches", key: "tabs", width: 9 },
    { header: "Objective score", key: "obj", width: 10 },
    { header: "Subjective score", key: "subj", width: 10 },
    { header: "Total score", key: "total", width: 10 },
    { header: "Max score", key: "max", width: 9 },
    { header: "Percentage", key: "pct", width: 11 },
    { header: "Weighted %", key: "wpct", width: 11 },
    ...sectionTitles.map((t, i) => ({ header: `${t} (%)`, key: `sec${i}`, width: 12 })),
    { header: "Recommendation", key: "rec", width: 20 },
    { header: "HR decision", key: "decision", width: 20 },
    { header: "Decided by", key: "decidedBy", width: 18 },
    { header: "Decided at", key: "decidedAt", width: 18 },
    { header: "Latest note", key: "note", width: 40 },
  ];

  const toRow = (c: (typeof rows)[number], i: number) => {
    const a = c.attempt;
    const secs = (a?.sectionScores as SectionScore[] | null) ?? [];
    const r: Record<string, unknown> = {
      sno: i + 1,
      cid: c.candidateCode ?? "",
      name: c.fullName,
      roll: c.rollNumber,
      email: c.email,
      mobile: c.mobile,
      college: c.college,
      course: c.course,
      spec: c.specialization ?? "",
      grad: c.graduationYear,
      exp: experienceText(c.experienceYears),
      drive: c.drive.name,
      role: c.role?.title ?? "",
      assessment: a?.assessment.title ?? "",
      state: label(a?.state),
      registered: c.createdAt,
      started: a?.startedAt ?? null,
      submitted: a?.submittedAt ?? null,
      time: a?.timeTakenSec != null ? Math.round(a.timeTakenSec / 6) / 10 : null,
      reason: label(a?.submitReason),
      tabs: a?.tabSwitchCount ?? 0,
      obj: a?.objectiveScore ?? null,
      subj: a?.subjectiveScore ?? null,
      total: a?.totalScore ?? null,
      max: a?.maxScore ?? null,
      pct: a?.percentage != null ? a.percentage / 100 : null,
      wpct: a?.weightedPercentage != null ? a.weightedPercentage / 100 : null,
      rec: label(a?.recommendation),
      decision: label(a?.hrDecision ?? "UNDECIDED"),
      decidedBy: a?.hrDecider?.name ?? "",
      decidedAt: a?.hrDecisionAt ?? null,
      note: a?.notes[0]?.body ?? "",
    };
    sectionTitles.forEach((t, k) => {
      const s = secs.find((x) => x.title === t);
      r[`sec${k}`] = s ? s.percentage / 100 : null;
    });
    return { r, decision: a?.hrDecision ?? "UNDECIDED" };
  };

  const wb = new ExcelJS.Workbook();
  wb.creator = `${settings.companyName} Recruitment Console`;
  wb.created = new Date();

  const styleHeader = (ws: ExcelJS.Worksheet) => {
    const h = ws.getRow(1);
    h.height = 32;
    h.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: GOLD } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: INK } };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    });
    ws.views = [{ state: "frozen", xSplit: 2, ySplit: 1 }];
  };

  const addSheet = (name: string, list: typeof rows) => {
    const ws = wb.addWorksheet(name.slice(0, 31));
    ws.columns = columns;
    list.forEach((c, i) => {
      const { r, decision } = toRow(c, i);
      const row = ws.addRow(r);
      row.getCell("decision").fill = { type: "pattern", pattern: "solid", fgColor: { argb: DECISION_FILL[decision] ?? DECISION_FILL.UNDECIDED } };
      row.getCell("decision").font = { bold: true };
    });
    for (const k of ["pct", "wpct", ...sectionTitles.map((_, i) => `sec${i}`)]) ws.getColumn(k).numFmt = "0.0%";
    for (const k of ["registered", "started", "submitted", "decidedAt"]) ws.getColumn(k).numFmt = "dd-mmm-yyyy hh:mm";
    styleHeader(ws);
    if (list.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
    return ws;
  };

  // ── Summary sheet ──
  const sum = wb.addWorksheet("Summary");
  sum.columns = [
    { header: "Metric", key: "k", width: 34 },
    { header: "Count", key: "v", width: 14 },
  ];
  const count = (fn: (c: (typeof rows)[number]) => boolean) => rows.filter(fn).length;
  const completed = count((c) => !!c.attempt && ["SUBMITTED", "EVALUATING", "EVALUATED"].includes(c.attempt.state));
  const scored = rows.filter((c) => c.attempt?.percentage != null);
  const avg = scored.length ? scored.reduce((x, c) => x + (c.attempt!.percentage ?? 0), 0) / scored.length / 100 : null;
  const lines: [string, unknown][] = [
    ["Total candidates", rows.length],
    ["Completed test", completed],
    ["Not started", count((c) => c.attempt?.state === "REGISTERED")],
    ["Average score", avg],
    ["", ""],
    ["HR: Selected", count((c) => c.attempt?.hrDecision === "SELECTED")],
    ["HR: Conditionally selected", count((c) => c.attempt?.hrDecision === "CONDITIONALLY_SELECTED")],
    ["HR: On hold", count((c) => c.attempt?.hrDecision === "ON_HOLD")],
    ["HR: Rejected", count((c) => c.attempt?.hrDecision === "REJECTED")],
    ["HR: Undecided", count((c) => !c.attempt || c.attempt.hrDecision === "UNDECIDED")],
    ["", ""],
    ["Recommendation: Qualified", count((c) => c.attempt?.recommendation === "QUALIFIED")],
    ["Recommendation: Conditionally selected", count((c) => c.attempt?.recommendation === "CONDITIONALLY_SELECTED")],
    ["Recommendation: Not qualified", count((c) => c.attempt?.recommendation === "NOT_QUALIFIED")],
    ["Recommendation: Pending HR review", count((c) => c.attempt?.recommendation === "PENDING_HR_REVIEW")],
    ["", ""],
    ["Generated at", new Date()],
    ["Generated by", `${user.name} (${user.email})`],
    ["Filters", ids.length ? `${ids.length} selected candidate(s)` : JSON.stringify(params)],
  ];
  lines.forEach(([k, v]) => sum.addRow({ k, v }));
  sum.getCell("B5").numFmt = "0.0%";
  sum.getCell(`B${lines.length - 1}`).numFmt = "dd-mmm-yyyy hh:mm";
  styleHeader(sum);
  sum.views = [{ state: "frozen", ySplit: 1 }];

  // ── Detail sheets ──
  addSheet("All candidates", rows);
  addSheet("Selected", rows.filter((c) => c.attempt?.hrDecision === "SELECTED"));
  addSheet("Conditionally selected", rows.filter((c) => c.attempt?.hrDecision === "CONDITIONALLY_SELECTED"));
  addSheet("On hold", rows.filter((c) => c.attempt?.hrDecision === "ON_HOLD"));
  addSheet("Rejected", rows.filter((c) => c.attempt?.hrDecision === "REJECTED"));
  addSheet("Undecided", rows.filter((c) => !c.attempt || c.attempt.hrDecision === "UNDECIDED"));

  const buf = await wb.xlsx.writeBuffer();
  await audit({ type: "STAFF", id: user.id }, "export.candidates_xlsx", null, { filters: params, rows: rows.length });

  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="candidates-${stamp}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
