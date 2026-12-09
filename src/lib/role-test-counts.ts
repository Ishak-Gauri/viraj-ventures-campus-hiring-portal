// Shared, browser-safe helpers for "how many questions from each part of a role's test".
// No database / server imports here: the drive forms (client) and the server both use it.

/** The three parts every role test is made of (these are the section names candidates see). */
export const SECTION_TITLES = {
  core: "Role knowledge",
  aptitude: "Aptitude & reasoning",
  written: "Written answer",
} as const;

export interface SectionCounts {
  core: number;
  aptitude: number;
  written: number;
}

/** A test needs at least this many questions in total. */
export const MIN_TOTAL = 5;
/** Starting suggestion: 20 role knowledge + 5 aptitude + 1 written. */
export const DEFAULT_TOTAL = 26;

export const totalOf = (c: SectionCounts) => c.core + c.aptitude + c.written;
export const sameCounts = (a: SectionCounts, b: SectionCounts) =>
  a.core === b.core && a.aptitude === b.aptitude && a.written === b.written;

/**
 * Split a total into the three parts: about 20% aptitude, one written answer (when the total is 10+),
 * the rest role knowledge. Never asks for more than a part's bank has; the gap goes to the next part.
 * `pools` = how many usable questions the bank has for each part.
 */
export function autoSplit(total: number, pools: SectionCounts): SectionCounts {
  const n = Math.max(
    0,
    Math.min(Math.round(Number(total)) || 0, totalOf(pools)),
  );
  let written = n >= 10 ? Math.min(1, pools.written) : 0;
  let aptitude =
    n >= 10
      ? Math.min(Math.max(1, Math.round((n - written) * 0.2)), pools.aptitude)
      : 0;
  let core = n - written - aptitude;
  if (core > pools.core) {
    let extra = core - pools.core;
    core = pools.core;
    const a = Math.min(extra, pools.aptitude - aptitude);
    aptitude += a;
    extra -= a;
    written += Math.min(extra, pools.written - written);
  }
  return { core, aptitude, written };
}

/**
 * Read the per-part counts out of a published test (by the section names above).
 * Returns null for tests built by hand with other section names, where the parts cannot be told apart.
 */
export function countsFromSnapshot(snapshot: unknown): SectionCounts | null {
  const s = (snapshot ?? null) as {
    totalQuestions?: number;
    sections?: { title?: string; questionCount?: number }[];
  } | null;
  if (!s?.sections?.length) return null;
  const get = (title: string) =>
    s.sections!.find((x) => x.title === title)?.questionCount ?? 0;
  const c = {
    core: get(SECTION_TITLES.core),
    aptitude: get(SECTION_TITLES.aptitude),
    written: get(SECTION_TITLES.written),
  };
  if (!c.core) return null;
  return typeof s.totalQuestions === "number" && totalOf(c) !== s.totalQuestions
    ? null
    : c;
}
