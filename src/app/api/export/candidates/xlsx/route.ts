import ExcelJS from "exceljs";
import { experienceText } from "@/lib/experience-levels";
import { prisma } from "@/lib/db";
import { staffOrResponse } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { candidateOrder, candidateWhere } from "@/lib/candidate-filters";
import { filtersFrom } from "@/lib/candidate-selection";
import { getSettings } from "@/lib/settings";
import type { SectionScore } from "@/lib/types";
import { denseRank, sectionMarks } from "@/lib/leaderboard";
import { driveAnalytics, type AnalyticsRow } from "@/lib/drive-analytics";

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

  // Ranks: same percentage = same rank. "Drive rank" compares everyone in the drive by %,
  // "Role rank" compares only candidates who took the same role's test.
  const driveRank = new Map<string, { rank: number; tied: boolean }>();
  const roleRank = new Map<string, { rank: number; tied: boolean }>();
  const groups = (key: (c: (typeof rows)[number]) => string) => {
    const m = new Map<string, typeof rows>();
    for (const c of rows) m.set(key(c), [...(m.get(key(c)) ?? []), c]);
    return [...m.values()];
  };
  const rankable = (c: (typeof rows)[number]) => (c.attempt?.state === "EVALUATED" ? c.attempt.percentage : null);
  for (const g of groups((c) => c.driveId)) for (const r of denseRank(g, rankable)) driveRank.set(r.id, { rank: r.rank, tied: r.tied });
  for (const g of groups((c) => `${c.driveId}|${c.roleId ?? ""}`)) for (const r of denseRank(g, rankable)) roleRank.set(r.id, { rank: r.rank, tied: r.tied });
  const rankText = (x?: { rank: number; tied: boolean }) => (x ? x.rank : "");

  // Every section title that appears → a "marks" and a "%" column each
  const sectionTitles = [...new Set(rows.flatMap((c) => ((c.attempt?.sectionScores as SectionScore[] | null) ?? []).map((s) => s.title)))];

  const columns: Partial<ExcelJS.Column>[] = [
    { header: "S.No", key: "sno", width: 6 },
    { header: "Drive rank", key: "drank", width: 9 },
    { header: "Role rank", key: "rrank", width: 9 },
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
    ...sectionTitles.flatMap((t, i) => [
      { header: `${t} (marks)`, key: `secm${i}`, width: 12 },
      { header: `${t} (%)`, key: `sec${i}`, width: 10 },
    ]),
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
      drank: rankText(driveRank.get(c.id)),
      rrank: rankText(roleRank.get(c.id)),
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
      r[`secm${k}`] = s ? sectionMarks(secs, t) : "";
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
    { header: "Metric", key: "k", width: 38 },
    { header: "Count", key: "v", width: 46 },
  ];
  // Filters in plain words (drive name instead of its internal id)
  const FILTER_LABEL: Record<string, string> = {
    drive: "Drive",
    role: "Job role",
    q: "Search",
    college: "College",
    course: "Course",
    state: "Test status",
    rec: "Recommendation",
    decision: "HR decision",
    min: "Min score %",
    max: "Max score %",
    sort: "Sorted by",
  };
  const driveName = params.drive ? (await prisma.drive.findUnique({ where: { id: params.drive }, select: { name: true } }))?.name : null;
  const filterText = ids.length
    ? `${ids.length} selected candidate(s)`
    : Object.entries(params)
        .filter(([k, v]) => v && k !== "sort")
        .map(([k, v]) => `${FILTER_LABEL[k] ?? k}: ${k === "drive" ? driveName ?? v : k === "rec" || k === "decision" || k === "state" ? label(String(v)) : v}`)
        .join(" · ") || "All candidates (no filter)";
  const generatedAt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date()) + " IST";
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
    ["Generated at", generatedAt],
    ["Generated by", `${user.name} (${user.email})`],
    ["Filters", filterText],
  ];
  lines.forEach(([k, v]) => sum.addRow({ k, v }));
  sum.getCell("B5").numFmt = "0.0%";
  sum.getColumn("v").alignment = { horizontal: "left", wrapText: true };
  if (driveName) {
    // Title row above the table: which drive this report is for
    sum.insertRow(1, { k: `${settings.companyName} — ${driveName}` });
    sum.mergeCells(1, 1, 1, 2);
    const t = sum.getRow(1);
    t.height = 28;
    t.font = { bold: true, size: 14, color: { argb: INK } };
    t.getCell(1).alignment = { vertical: "middle" };
  }
  const headRow = driveName ? 2 : 1;
  sum.getRow(headRow).height = 32;
  sum.getRow(headRow).eachCell((cell) => {
    cell.font = { bold: true, color: { argb: GOLD } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: INK } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  });
  sum.views = [{ state: "frozen", ySplit: headRow }];

  // ── Scoreboard: one block per drive, best first, ties share a rank ──
  const board = wb.addWorksheet("Scoreboard");
  board.columns = [
    { header: "Drive", key: "drive", width: 26 },
    { header: "Rank", key: "rank", width: 9 },
    { header: "Role rank", key: "rrank", width: 9 },
    { header: "Candidate ID", key: "cid", width: 15 },
    { header: "Full name", key: "name", width: 24 },
    { header: "Roll number", key: "roll", width: 16 },
    { header: "College", key: "college", width: 26 },
    { header: "Job role", key: "role", width: 20 },
    { header: "Score", key: "score", width: 11 },
    { header: "Percentage", key: "pct", width: 11 },
    ...sectionTitles.map((t, i) => ({ header: `${t} (marks)`, key: `secm${i}`, width: 13 })),
    { header: "Time taken (min)", key: "time", width: 10 },
    { header: "Recommendation", key: "rec", width: 20 },
    { header: "HR decision", key: "decision", width: 18 },
  ];
  const ranked = rows
    .filter((c) => driveRank.has(c.id))
    .sort(
      (x, y) =>
        x.drive.name.localeCompare(y.drive.name) ||
        driveRank.get(x.id)!.rank - driveRank.get(y.id)!.rank ||
        // same rank → names A to Z
        x.fullName.localeCompare(y.fullName, "en", { sensitivity: "base" }),
    );
  for (const c of ranked) {
    const a = c.attempt!;
    const secs = (a.sectionScores as SectionScore[] | null) ?? [];
    const dr = driveRank.get(c.id)!;
    const row = board.addRow({
      drive: c.drive.name,
      rank: rankText(dr),
      rrank: rankText(roleRank.get(c.id)),
      cid: c.candidateCode ?? "",
      name: c.fullName,
      roll: c.rollNumber,
      college: c.college,
      role: c.role?.title ?? "",
      score: `${a.totalScore ?? "—"} / ${a.maxScore ?? "—"}`,
      pct: a.percentage != null ? a.percentage / 100 : null,
      ...Object.fromEntries(sectionTitles.map((t, i) => [`secm${i}`, sectionMarks(secs, t)])),
      time: a.timeTakenSec != null ? Math.round(a.timeTakenSec / 6) / 10 : null,
      rec: label(a.recommendation),
      decision: label(a.hrDecision ?? "UNDECIDED"),
    });
    if (dr.rank <= 3) {
      const fill = dr.rank === 1 ? "FFFDE68A" : dr.rank === 2 ? "FFE5E7EB" : "FFFED7AA";
      row.eachCell((cell) => (cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: fill } }));
      row.font = { bold: dr.rank === 1 };
    }
  }
  board.getColumn("pct").numFmt = "0.0%";
  styleHeader(board);
  board.getRow(1).height = 46; // room for long section names like "Aptitude & reasoning (marks)"
  board.views = [{ state: "frozen", xSplit: 5, ySplit: 1 }];
  if (ranked.length) board.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: board.columns.length } };

  // ── Analytics: every number from the drive report, per drive ──
  const an = wb.addWorksheet("Analytics");
  an.columns = [
    { key: "a", width: 34 },
    { key: "b", width: 14 },
    { key: "c", width: 14 },
    { key: "d", width: 14 },
    { key: "e", width: 14 },
    { key: "f", width: 14 },
  ];
  // A percentage cell: stored as a fraction with a % format; "—" when there is no value.
  type PctVal = { pct: number | null };
  const P = (v: number | null): PctVal => ({ pct: v });
  const title = (text: string) => {
    const r = an.addRow({ a: text });
    r.font = { bold: true, size: 13, color: { argb: GOLD } };
    r.getCell("a").fill = { type: "pattern", pattern: "solid", fgColor: { argb: INK } };
    an.mergeCells(r.number, 1, r.number, 6);
    r.height = 24;
  };
  const head = (...cols: string[]) => {
    const r = an.addRow(Object.fromEntries(cols.map((c, i) => ["abcdef"[i], c])));
    r.font = { bold: true };
    r.eachCell((cell) => (cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } }));
  };
  const line = (...vals: (string | number | PctVal)[]) => {
    const r = an.addRow({});
    vals.forEach((v, i) => {
      const cell = r.getCell(i + 1);
      if (typeof v === "object") {
        cell.value = v.pct == null ? "—" : v.pct / 100;
        if (v.pct != null) cell.numFmt = "0.0%";
      } else cell.value = v;
    });
    return r;
  };
  const byDrive = new Map<string, typeof rows>();
  for (const c of rows) byDrive.set(c.drive.name, [...(byDrive.get(c.drive.name) ?? []), c]);
  for (const [driveName, list] of byDrive) {
    const A = driveAnalytics(
      list.map(
        (c): AnalyticsRow => ({
          college: c.college,
          role: c.role?.title ?? "Common test",
          state: c.attempt?.state ?? null,
          percentage: c.attempt?.percentage ?? null,
          timeTakenSec: c.attempt?.timeTakenSec ?? null,
          recommendation: c.attempt?.recommendation ?? null,
          hrDecision: c.attempt?.hrDecision ?? null,
          tabSwitchCount: c.attempt?.tabSwitchCount ?? 0,
          sectionScores: (c.attempt?.sectionScores as SectionScore[] | null) ?? null,
        }),
      ),
    );
    title(`${driveName} — analytics`);
    head("Participation", "Count");
    line("Registered", A.registered);
    line("Started the test", A.started);
    line("Completed the test", A.completed);
    line("Evaluated (result ready)", A.evaluated);
    line("Completion rate", P(A.completionRate));
    line("Left the test window at least once", A.tabSwitchers);
    line("Average time taken (min)", A.avgTimeSec != null ? Math.round(A.avgTimeSec / 6) / 10 : "—");
    an.addRow({});
    head("Scores", "Value");
    line("Average score", P(A.avgPct));
    line("Median score", P(A.medianPct));
    line("Top score", P(A.topPct));
    line("Lowest score", P(A.lowestPct));
    an.addRow({});
    head("Score distribution", "Candidates");
    for (const b of A.buckets) line(b.label, b.count);
    an.addRow({});
    head("Section", "Candidates", "Average %", "Average marks", "Max marks", "Below cut-off");
    for (const sct of A.sections)
      line(sct.title, sct.candidates, P(sct.avgPct), sct.avgObtained != null ? Math.round(sct.avgObtained * 100) / 100 : "—", sct.max ?? "—", sct.belowCutoff);
    an.addRow({});
    head("Job role", "Registered", "Completed", "Average %", "Top %", "Qualified");
    for (const r of A.roles) line(r.name, r.registered, r.completed, P(r.avgPct), P(r.topPct), r.qualified);
    an.addRow({});
    head("College", "Registered", "Completed", "Average %", "Qualified");
    for (const c of A.colleges) line(c.name, c.registered, c.completed, P(c.avgPct), c.qualified);
    an.addRow({});
    head("Recommendation", "Candidates");
    for (const r of A.recommendations) line(label(r.key), r.count);
    an.addRow({});
    head("HR decision", "Candidates");
    for (const d of A.decisions) line(label(d.key), d.count);
    an.addRow({});
    an.addRow({});
  }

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
