// Server-side PDF of a candidate's submitted assessment (questions, options, selected vs correct answers, marks).
import fs from "node:fs";
import { experienceText } from "../experience-levels";
import PDFDocument from "pdfkit";
import { prisma } from "../db";
import type { QuestionSnapshot, SectionScore } from "../types";

const plain = (s: string) => (s ?? "").replace(/```[a-zA-Z0-9+#-]*\n?/g, "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1");

type Doc = PDFKit.PDFDocument;

const INK = "#0b0b0c";
const GOLD = "#b88a1f";
const GREEN = "#047857";
const RED = "#b91c1c";
const MUTED = "#64748b";
const LINE = "#cbd5e1";
const LETTERS = "ABCDEFGH";

// Unicode TTF if available (₹, Hindi etc.); falls back to built-in Helvetica.
const FONT_CANDIDATES: [string, string][] = [
  [process.env.PDF_FONT_PATH ?? "", process.env.PDF_FONT_BOLD_PATH ?? ""],
  ["C:\\Windows\\Fonts\\Nirmala.ttf", "C:\\Windows\\Fonts\\NirmalaB.ttf"],
  ["C:\\Windows\\Fonts\\arial.ttf", "C:\\Windows\\Fonts\\arialbd.ttf"],
  ["/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf", "/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf"],
  ["/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"],
  ["/usr/share/fonts/dejavu/DejaVuSans.ttf", "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf"],
];
let fontCache: { regular: string; bold: string; unicode: boolean } | null = null;
function fonts() {
  if (fontCache) return fontCache;
  for (const [r, b] of FONT_CANDIDATES) {
    if (r && fs.existsSync(r)) {
      fontCache = { regular: r, bold: b && fs.existsSync(b) ? b : r, unicode: true };
      return fontCache;
    }
  }
  fontCache = { regular: "Helvetica", bold: "Helvetica-Bold", unicode: false };
  return fontCache;
}
const safe = (s: string) =>
  fonts().unicode
    ? s
    : s
        .replace(/₹/g, "Rs.")
        .replace(/[‘’]/g, "'")
        .replace(/[“”]/g, '"')
        .replace(/[–—]/g, "-")
        .replace(/…/g, "...")
        .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "?");

const fmt = (d: Date | null | undefined) =>
  d ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(d) : "—";
const label = (s: string | null | undefined) => (s ? s.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) : "—");
const num = (n: number | null | undefined) => (n == null ? "—" : String(Math.round(n * 100) / 100));

export async function loadCandidates(ids: string[]) {
  return prisma.candidate.findMany({
    where: { id: { in: ids } },
    orderBy: { fullName: "asc" },
    include: {
      drive: { select: { name: true } },
      role: { select: { title: true } },
      attempt: {
        include: {
          assessment: { select: { title: true } },
          hrDecider: { select: { name: true } },
          questions: {
            orderBy: { position: "asc" },
            include: { reviews: { orderBy: { createdAt: "desc" }, take: 1, include: { reviewer: { select: { name: true } } } } },
          },
        },
      },
    },
  });
}
type Cand = Awaited<ReturnType<typeof loadCandidates>>[number];

export const isSubmitted = (c: Cand) => !!c.attempt && !["REGISTERED", "IN_PROGRESS"].includes(c.attempt.state);

/** Build one PDF containing every candidate (each starts on a new page). */
export async function buildCandidatesPdf(cands: Cand[], meta: { company: string; generatedBy: string }): Promise<Buffer> {
  const f = fonts();
  const doc = new PDFDocument({ size: "A4", margins: { top: 50, bottom: 55, left: 45, right: 45 }, bufferPages: true, info: { Title: "Candidate assessment report", Author: meta.company } });
  if (f.unicode) {
    doc.registerFont("R", f.regular);
    doc.registerFont("B", f.bold);
  } else {
    doc.registerFont("R", "Helvetica");
    doc.registerFont("B", "Helvetica-Bold");
  }
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((res) => doc.on("end", () => res(Buffer.concat(chunks))));

  cands.forEach((c, i) => {
    if (i > 0) doc.addPage();
    renderCandidate(doc, c, meta);
  });

  // Footer on every page
  const range = doc.bufferedPageRange();
  for (let p = range.start; p < range.start + range.count; p++) {
    doc.switchToPage(p);
    const y = doc.page.height - 38;
    doc.save().moveTo(45, y - 6).lineTo(doc.page.width - 45, y - 6).lineWidth(0.5).strokeColor(LINE).stroke().restore();
    doc.font("R").fontSize(8).fillColor(MUTED)
      .text(safe(`${meta.company} · Confidential · Generated ${fmt(new Date())} by ${meta.generatedBy}`), 45, y, { width: 380, lineBreak: false })
      .text(`Page ${p - range.start + 1} of ${range.count}`, doc.page.width - 145, y, { width: 100, align: "right", lineBreak: false });
  }
  doc.end();
  return done;
}

function ensureSpace(doc: Doc, h: number) {
  if (doc.y + h > doc.page.height - doc.page.margins.bottom) doc.addPage();
}

function sectionTitle(doc: Doc, t: string) {
  ensureSpace(doc, 40);
  doc.moveDown(0.6);
  doc.font("B").fontSize(12).fillColor(INK).text(safe(t));
  const y = doc.y + 2;
  doc.save().moveTo(45, y).lineTo(doc.page.width - 45, y).lineWidth(1).strokeColor(GOLD).stroke().restore();
  doc.moveDown(0.5);
}

/** Two-column key/value grid with borders. */
function kvTable(doc: Doc, rows: [string, string][]) {
  const x = 45;
  const w = doc.page.width - 90;
  const colW = w / 2;
  for (let i = 0; i < rows.length; i += 2) {
    const pair = rows.slice(i, i + 2);
    const heights = pair.map(([k, v]) =>
      Math.max(doc.font("R").fontSize(9).heightOfString(safe(v), { width: colW - 120 }), 12) + 10,
    );
    const h = Math.max(...heights);
    ensureSpace(doc, h);
    const y = doc.y;
    pair.forEach(([k, v], j) => {
      const cx = x + j * colW;
      doc.save().rect(cx, y, colW, h).lineWidth(0.5).strokeColor(LINE).stroke().restore();
      doc.save().rect(cx, y, 110, h).fill("#f8fafc").restore();
      doc.font("B").fontSize(8.5).fillColor(MUTED).text(safe(k), cx + 6, y + 5, { width: 100 });
      doc.font("R").fontSize(9).fillColor(INK).text(safe(v), cx + 116, y + 5, { width: colW - 122 });
    });
    doc.y = y + h;
  }
  doc.x = x;
}

/** Simple bordered table. */
function table(doc: Doc, headers: string[], widths: number[], rows: string[][]) {
  const x0 = 45;
  const drawRow = (cells: string[], bold: boolean, fill?: string) => {
    const h = Math.max(...cells.map((c, i) => doc.font(bold ? "B" : "R").fontSize(9).heightOfString(safe(c), { width: widths[i] - 10 }))) + 10;
    ensureSpace(doc, h);
    const y = doc.y;
    let x = x0;
    cells.forEach((c, i) => {
      if (fill) doc.save().rect(x, y, widths[i], h).fill(fill).restore();
      doc.save().rect(x, y, widths[i], h).lineWidth(0.5).strokeColor(LINE).stroke().restore();
      doc.font(bold ? "B" : "R").fontSize(9).fillColor(bold ? "#ffffff" : INK).text(safe(c), x + 5, y + 5, { width: widths[i] - 10 });
      x += widths[i];
    });
    doc.y = y + h;
  };
  drawRow(headers, true, INK);
  rows.forEach((r) => drawRow(r, false));
  doc.x = x0;
}

function renderCandidate(doc: Doc, c: Cand, meta: { company: string }) {
  const a = c.attempt!;
  const W = doc.page.width - 90;

  // Header band
  doc.save().rect(0, 0, doc.page.width, 78).fill(INK).restore();
  doc.font("B").fontSize(16).fillColor("#f0d78c").text(safe(meta.company), 45, 22);
  doc.font("R").fontSize(10).fillColor("#e2e8f0").text("Candidate Assessment Report", 45, 44);
  doc.font("B").fontSize(11).fillColor("#f0d78c").text(safe(c.candidateCode ?? ""), 45, 30, { width: W, align: "right" });
  doc.y = 96;
  doc.x = 45;

  doc.font("B").fontSize(18).fillColor(INK).text(safe(c.fullName));
  doc.font("R").fontSize(10).fillColor(MUTED).text(safe(`${c.drive.name}${c.role ? ` · ${c.role.title}` : ""} · ${a.assessment.title}`));

  sectionTitle(doc, "Candidate details");
  kvTable(doc, [
    ["Candidate ID", c.candidateCode ?? "—"],
    ["Roll number", c.rollNumber],
    ["Email", c.email],
    ["Mobile", c.mobile],
    ["College", c.college],
    ["Course", `${c.course}${c.specialization ? ` — ${c.specialization}` : ""}`],
    ["Graduation year", String(c.graduationYear)],
    ["Work experience", experienceText(c.experienceYears)],
    ["Job role", c.role?.title ?? "—"],
    ["Started", fmt(a.startedAt)],
    ["Submitted", fmt(a.submittedAt)],
    ["Time taken", a.timeTakenSec != null ? `${Math.floor(a.timeTakenSec / 60)} min ${a.timeTakenSec % 60} s` : "—"],
    ["Submitted by", label(a.submitReason)],
    ["Tab switches", String(a.tabSwitchCount)],
    ["Test status", label(a.state)],
  ]);

  sectionTitle(doc, "Result");
  kvTable(doc, [
    ["Total score", `${num(a.totalScore)} / ${num(a.maxScore)}`],
    ["Percentage", a.percentage != null ? `${num(a.percentage)}%` : "—"],
    ["Objective", num(a.objectiveScore)],
    ["Subjective", num(a.subjectiveScore)],
    ["Recommendation", label(a.recommendation)],
    ["HR decision", `${label(a.hrDecision)}${a.hrDecider ? ` (by ${a.hrDecider.name}, ${fmt(a.hrDecisionAt)})` : ""}`],
  ]);
  const secs = (a.sectionScores as SectionScore[] | null) ?? [];
  if (secs.length) {
    doc.moveDown(0.6);
    table(
      doc,
      ["Section", "Marks", "Percentage", "Cut-off", "Status"],
      [W * 0.36, W * 0.16, W * 0.16, W * 0.16, W * 0.16],
      secs.map((s) => [s.title, `${s.obtained} / ${s.max}`, `${s.percentage}%`, s.minPercentage != null ? `${s.minPercentage}%` : "—", s.passed ? "Passed" : "Below cut-off"]),
    );
  }

  // Summary of answers (compact grid)
  sectionTitle(doc, "Answer summary");
  table(
    doc,
    ["Q", "Section", "Type", "Candidate's answer", "Correct answer", "Marks"],
    [W * 0.06, W * 0.17, W * 0.15, W * 0.24, W * 0.24, W * 0.14],
    a.questions.map((q) => {
      const s = q.snapshot as unknown as QuestionSnapshot;
      const order = q.optionOrder.length ? q.optionOrder : s.options.map((o) => o.id);
      const letter = (id: string) => LETTERS[order.indexOf(id)] ?? "?";
      const chosen = s.type === "SUBJECTIVE" ? (q.answerText?.trim() ? "Written answer" : "Not answered") : q.answerOptionIds.length ? q.answerOptionIds.map(letter).sort().join(", ") : "Not answered";
      const key = s.type === "SUBJECTIVE" ? "Rubric (see below)" : s.correctOptionIds.map(letter).sort().join(", ");
      return [String(q.position), s.sectionTitle, label(s.type), chosen, key, `${num(q.finalScore)} / ${s.marks}`];
    }),
  );

  // Detailed questions
  sectionTitle(doc, "Questions & answers (as shown to the candidate)");
  for (const q of a.questions) {
    const s = q.snapshot as unknown as QuestionSnapshot;
    ensureSpace(doc, 70);
    const top = doc.y;
    doc.font("B").fontSize(10).fillColor(INK).text(safe(`Q${q.position}.  `), 45, top, { continued: true }).font("R").text(safe(plain(s.stem)), { width: W });
    doc.font("R").fontSize(8.5).fillColor(MUTED).text(safe(`${s.sectionTitle} · ${label(s.type)} · ${label(s.difficulty)} · ${s.marks} mark(s)${s.negativeMarks && s.type !== "SUBJECTIVE" ? ` · −${s.negativeMarks} if wrong` : ""}`));
    doc.moveDown(0.3);

    if (s.type !== "SUBJECTIVE") {
      const order = q.optionOrder.length ? q.optionOrder : s.options.map((o) => o.id);
      const byId = new Map(s.options.map((o) => [o.id, o]));
      order.forEach((oid, i) => {
        const o = byId.get(oid);
        if (!o) return;
        const chosen = q.answerOptionIds.includes(oid);
        const correct = s.correctOptionIds.includes(oid);
        const tag = [chosen ? "Ticked" : "", correct ? "Correct answer" : ""].filter(Boolean).join(" · ");
        const color = correct ? GREEN : chosen ? RED : INK;
        const text = safe(`${LETTERS[i]}.  ${plain(o.text)}${tag ? `   [${tag}]` : ""}`);
        const tw = W - 48;
        const h = doc.font(correct || chosen ? "B" : "R").fontSize(9.5).heightOfString(text, { width: tw }) + 8;
        ensureSpace(doc, h);
        const y = doc.y;
        if (correct || chosen) doc.save().rect(55, y - 2, W - 10, h).fill(correct ? "#ecfdf5" : "#fef2f2").restore();
        doc.save().rect(55, y - 2, W - 10, h).lineWidth(0.4).strokeColor(LINE).stroke().restore();
        // exam-style tick box
        const bx = 62, by = y + 1.5, bs = 10;
        const boxColor = chosen ? (correct ? GREEN : RED) : correct ? GREEN : "#94a3b8";
        if (s.type === "MULTIPLE_CHOICE") doc.save().rect(bx, by, bs, bs).lineWidth(1).strokeColor(boxColor).stroke().restore();
        else doc.save().circle(bx + bs / 2, by + bs / 2, bs / 2).lineWidth(1).strokeColor(boxColor).stroke().restore();
        if (chosen) {
          if (correct)
            doc.save().moveTo(bx + 2, by + 5.2).lineTo(bx + 4.3, by + 7.8).lineTo(bx + 8.5, by + 2.2).lineWidth(1.6).strokeColor(GREEN).stroke().restore();
          else
            doc.save().moveTo(bx + 2.3, by + 2.3).lineTo(bx + 7.7, by + 7.7).moveTo(bx + 7.7, by + 2.3).lineTo(bx + 2.3, by + 7.7).lineWidth(1.6).strokeColor(RED).stroke().restore();
        }
        doc.font(correct || chosen ? "B" : "R").fontSize(9.5).fillColor(color).text(text, 80, y + 2, { width: tw });
        doc.y = y + h;
      });
      const answered = q.answerOptionIds.length > 0;
      const result = !answered ? "Not answered" : (q.finalScore ?? 0) > 0 ? "Correct" : "Incorrect";
      doc.moveDown(0.3);
      doc.font("B").fontSize(9).fillColor(result === "Correct" ? GREEN : result === "Incorrect" ? RED : MUTED)
        .text(safe(`Result: ${result} · Marks awarded: ${num(q.finalScore)} / ${s.marks}`), 55);
    } else {
      const box = (title: string, body: string, fill: string) => {
        const t = safe(body || "—");
        const h = doc.font("R").fontSize(9.5).heightOfString(t, { width: W - 30 }) + 24;
        ensureSpace(doc, Math.min(h, 200));
        const y = doc.y;
        doc.save().rect(55, y, W - 10, h).fill(fill).restore();
        doc.save().rect(55, y, W - 10, h).lineWidth(0.4).strokeColor(LINE).stroke().restore();
        doc.font("B").fontSize(8.5).fillColor(MUTED).text(safe(title), 63, y + 5);
        doc.font("R").fontSize(9.5).fillColor(INK).text(t, 63, y + 17, { width: W - 30 });
        doc.y = Math.max(doc.y, y + h) + 4;
      };
      box("Candidate's answer", q.answerText?.trim() || "Not answered", "#f8fafc");
      if (s.expectedAnswer) box("Expected answer", s.expectedAnswer, "#ecfdf5");
      if (s.rubric?.length) box("Rubric", s.rubric.map((r) => `• ${r.criterion} — ${r.maxMarks}`).join("\n"), "#fffbeb");
      if (q.aiScore != null || q.aiRationale)
        box(
          `AI evaluation (recommendation)${q.aiConfidence != null ? ` · confidence ${Math.round(q.aiConfidence * 100)}%` : ""}`,
          `Proposed: ${num(q.aiScore)} / ${s.marks}\n${q.aiRationale ?? ""}${q.aiMissing.length ? `\nMissing: ${q.aiMissing.join("; ")}` : ""}`,
          "#f5f3ff",
        );
      const rv = q.reviews[0];
      doc.font("B").fontSize(9).fillColor(INK).text(
        safe(`Final marks: ${num(q.finalScore)} / ${s.marks}${rv ? ` · reviewed by ${rv.reviewer.name}: ${rv.reason}` : ""}`),
        55,
      );
    }
    doc.moveDown(0.4);
    const y = doc.y;
    doc.save().moveTo(45, y).lineTo(doc.page.width - 45, y).lineWidth(0.4).dash(2, { space: 2 }).strokeColor(LINE).stroke().undash().restore();
    doc.moveDown(0.6);
  }
}
