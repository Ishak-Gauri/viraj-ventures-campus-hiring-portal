// Drive analytics computed from candidate rows. Pure (no database), so the Excel export,
// the team report e-mail and the tests all use exactly the same numbers.
import type { SectionScore } from "./types";

export interface AnalyticsRow {
  college: string;
  role: string;
  state: string | null; // attempt state, null = no attempt
  percentage: number | null;
  timeTakenSec: number | null;
  recommendation: string | null;
  hrDecision: string | null;
  tabSwitchCount: number;
  sectionScores: SectionScore[] | null;
}

const DONE = ["SUBMITTED", "EVALUATING", "EVALUATED"];
const avgOf = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
function median(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export interface DriveAnalytics {
  registered: number;
  started: number;
  completed: number;
  evaluated: number;
  completionRate: number | null; // 0–100
  avgPct: number | null;
  medianPct: number | null;
  topPct: number | null;
  lowestPct: number | null;
  avgTimeSec: number | null;
  tabSwitchers: number;
  buckets: { label: string; count: number }[]; // 0–10 %, 10–20 % …
  recommendations: { key: string; count: number }[];
  decisions: { key: string; count: number }[];
  sections: { title: string; candidates: number; avgPct: number | null; avgObtained: number | null; max: number | null; belowCutoff: number }[];
  colleges: { name: string; registered: number; completed: number; avgPct: number | null; qualified: number }[];
  roles: { name: string; registered: number; completed: number; avgPct: number | null; topPct: number | null; qualified: number }[];
}

function countBy(values: (string | null)[]) {
  const m = new Map<string, number>();
  for (const v of values) m.set(v ?? "NONE", (m.get(v ?? "NONE") ?? 0) + 1);
  return [...m.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count);
}

export function driveAnalytics(rows: AnalyticsRow[]): DriveAnalytics {
  const evaluated = rows.filter((r) => r.state === "EVALUATED" && r.percentage != null);
  const pcts = evaluated.map((r) => r.percentage as number);
  const completed = rows.filter((r) => r.state && DONE.includes(r.state));
  const times = completed.map((r) => r.timeTakenSec).filter((t): t is number => t != null);

  const buckets = Array.from({ length: 10 }, (_, i) => ({ label: `${i * 10}–${i * 10 + 10}%`, count: 0 }));
  for (const p of pcts) buckets[Math.min(9, Math.max(0, Math.floor(p / 10)))].count++;

  const secMap = new Map<string, { n: number; pcts: number[]; obtained: number[]; max: number | null; below: number }>();
  for (const r of evaluated)
    for (const s of r.sectionScores ?? []) {
      const e = secMap.get(s.title) ?? { n: 0, pcts: [], obtained: [], max: null, below: 0 };
      e.n++;
      e.pcts.push(s.percentage);
      e.obtained.push(s.obtained);
      e.max = e.max == null ? s.max : Math.max(e.max, s.max);
      if (!s.passed) e.below++;
      secMap.set(s.title, e);
    }

  const group = <K extends "college" | "role">(key: K) => {
    const m = new Map<string, AnalyticsRow[]>();
    for (const r of rows) m.set(r[key] || "—", [...(m.get(r[key] || "—") ?? []), r]);
    return [...m.entries()].map(([name, list]) => {
      const ev = list.filter((r) => r.state === "EVALUATED" && r.percentage != null).map((r) => r.percentage as number);
      return {
        name,
        registered: list.length,
        completed: list.filter((r) => r.state && DONE.includes(r.state)).length,
        avgPct: avgOf(ev),
        topPct: ev.length ? Math.max(...ev) : null,
        qualified: list.filter((r) => r.recommendation === "QUALIFIED").length,
      };
    });
  };

  return {
    registered: rows.length,
    started: rows.filter((r) => r.state && r.state !== "REGISTERED").length,
    completed: completed.length,
    evaluated: evaluated.length,
    completionRate: rows.length ? (completed.length / rows.length) * 100 : null,
    avgPct: avgOf(pcts),
    medianPct: median(pcts),
    topPct: pcts.length ? Math.max(...pcts) : null,
    lowestPct: pcts.length ? Math.min(...pcts) : null,
    avgTimeSec: avgOf(times),
    tabSwitchers: completed.filter((r) => r.tabSwitchCount > 0).length,
    buckets,
    recommendations: countBy(evaluated.map((r) => r.recommendation)),
    decisions: countBy(rows.map((r) => r.hrDecision ?? "UNDECIDED")),
    sections: [...secMap.entries()].map(([title, e]) => ({
      title,
      candidates: e.n,
      avgPct: avgOf(e.pcts),
      avgObtained: avgOf(e.obtained),
      max: e.max,
      belowCutoff: e.below,
    })),
    colleges: group("college")
      .map((c) => ({ name: c.name, registered: c.registered, completed: c.completed, avgPct: c.avgPct, qualified: c.qualified }))
      .sort((a, b) => b.registered - a.registered),
    roles: group("role").sort((a, b) => a.name.localeCompare(b.name)),
  };
}
