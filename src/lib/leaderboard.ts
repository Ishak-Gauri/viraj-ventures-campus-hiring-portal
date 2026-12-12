// Scoreboard ranking. Pure functions: safe in tests, the browser and the Excel export.
import type { SectionScore } from "./types";

/**
 * Dense ranking, highest score first: everyone with the same score shares the rank,
 * and the next score gets the next number (e.g. 16, 16, 15 → ranks 1, 1, 2).
 * Scores are compared to 2 decimals so 72.000001 and 72 count as a tie.
 * Items without a score are left out (they have no result yet).
 */
export function denseRank<T>(items: T[], score: (t: T) => number | null | undefined): (T & { rank: number; tied: boolean })[] {
  const scored = items
    .map((t) => ({ t, s: score(t) }))
    .filter((x): x is { t: T; s: number } => typeof x.s === "number" && Number.isFinite(x.s))
    .map((x) => ({ t: x.t, s: Math.round(x.s * 100) / 100 }))
    .sort((a, b) => b.s - a.s);
  const counts = new Map<number, number>();
  for (const x of scored) counts.set(x.s, (counts.get(x.s) ?? 0) + 1);
  let rank = 0;
  let prev: number | null = null;
  return scored.map((x) => {
    if (prev === null || x.s !== prev) {
      rank += 1;
      prev = x.s;
    }
    return { ...x.t, rank, tied: (counts.get(x.s) ?? 0) > 1 };
  });
}

/** Section titles in the order they first appear (keeps the test's own section order). */
export function sectionTitles(lists: (SectionScore[] | null | undefined)[]): string[] {
  const seen: string[] = [];
  for (const l of lists) for (const s of l ?? []) if (!seen.includes(s.title)) seen.push(s.title);
  return seen;
}

/** "12 / 20" for a section, or "—" when the candidate's test had no such section. */
export function sectionMarks(list: SectionScore[] | null | undefined, title: string): string {
  const s = (list ?? []).find((x) => x.title === title);
  if (!s) return "—";
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, ""));
  return `${fmt(s.obtained)} / ${fmt(s.max)}`;
}

export interface GroupStat {
  name: string;
  students: number;
  average: number;
  top: number;
  qualified: number;
  conditional: number;
  notQualified: number;
  selected: number;
}

/**
 * Campus-wise / role-wise summary of evaluated results: students, average and best %, and
 * how many qualified / were selected. Sorted by average (best first), then by name.
 */
export function groupStats<T>(
  items: T[],
  key: (t: T) => string,
  pctOf: (t: T) => number | null | undefined,
  recOf: (t: T) => string | null | undefined,
  decisionOf: (t: T) => string | null | undefined,
): GroupStat[] {
  const m = new Map<string, { n: number; sum: number; top: number; q: number; c: number; nq: number; sel: number }>();
  for (const t of items) {
    const p = pctOf(t);
    if (typeof p !== "number" || !Number.isFinite(p)) continue;
    const k = key(t).trim() || "—";
    const g = m.get(k) ?? { n: 0, sum: 0, top: 0, q: 0, c: 0, nq: 0, sel: 0 };
    g.n += 1;
    g.sum += p;
    g.top = Math.max(g.top, p);
    const rec = recOf(t);
    if (rec === "QUALIFIED") g.q += 1;
    else if (rec === "CONDITIONALLY_SELECTED") g.c += 1;
    else if (rec === "NOT_QUALIFIED") g.nq += 1;
    const d = decisionOf(t);
    if (d === "SELECTED" || d === "CONDITIONALLY_SELECTED") g.sel += 1;
    m.set(k, g);
  }
  return [...m.entries()]
    .map(([name, g]) => ({
      name,
      students: g.n,
      average: Math.round((g.sum / g.n) * 100) / 100,
      top: Math.round(g.top * 100) / 100,
      qualified: g.q,
      conditional: g.c,
      notQualified: g.nq,
      selected: g.sel,
    }))
    .sort((a, b) => b.average - a.average || a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}
