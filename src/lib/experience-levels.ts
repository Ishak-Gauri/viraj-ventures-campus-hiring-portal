/**
 * Candidate experience levels for AI question generation: Fresher, then 1 to 10+ years.
 * JUNIOR / EXPERIENCED are older values; they are still accepted so saved forms and old
 * requests keep working.
 */
export const EXPERIENCE_LEVELS = ["FRESHER", "Y1", "Y2", "Y3", "Y4", "Y5", "Y6", "Y7", "Y8", "Y9", "Y10"] as const;
export const AUDIENCE_VALUES = [...EXPERIENCE_LEVELS, "JUNIOR", "EXPERIENCED"] as const;
export type Audience = (typeof AUDIENCE_VALUES)[number];

const LEGACY_YEARS: Record<string, number> = { JUNIOR: 1, EXPERIENCED: 3 };

/** Years of experience for a level (0 = fresher, 10 = 10 or more). */
export function experienceYears(level: string | undefined | null): number {
  if (!level || level === "FRESHER") return 0;
  if (level in LEGACY_YEARS) return LEGACY_YEARS[level];
  const n = Number(level.replace(/^Y/, ""));
  return Number.isInteger(n) && n >= 0 ? Math.min(n, 10) : 0;
}

export function levelForYears(years: number): (typeof EXPERIENCE_LEVELS)[number] {
  const y = Math.max(0, Math.min(10, Math.round(years)));
  return y === 0 ? "FRESHER" : (`Y${y}` as (typeof EXPERIENCE_LEVELS)[number]);
}

export function experienceLabel(level: string | undefined | null): string {
  const y = experienceYears(level);
  if (y === 0) return "Fresher (no experience)";
  if (y === 10) return "10+ years";
  return `${y} year${y === 1 ? "" : "s"}`;
}

/** Instruction line for the AI prompt. */
export function audienceInstruction(level: string | undefined | null): string {
  const y = experienceYears(level);
  if (y === 0) return "Candidates are final-year students / fresh graduates with no work experience.";
  const years = y === 10 ? "10 or more years" : `about ${y} year${y === 1 ? "" : "s"}`;
  const depth =
    y <= 2
      ? "Junior level: test solid basics and simple practical use."
      : y <= 5
        ? "Mid level: test practical, hands-on knowledge and common real-world problems."
        : y <= 8
          ? "Senior level: test design choices, trade-offs, debugging and best practices."
          : "Lead / expert level: test architecture, trade-offs at scale, mentoring and decision-making.";
  return `Candidates have ${years} of work experience. ${depth}`;
}

/** "Fresher", "3 years", "10+ years" for a stored number of years. */
export function experienceText(years: number | null | undefined): string {
  const y = Math.max(0, Math.min(10, Math.round(years ?? 0)));
  return y === 0 ? "Fresher" : experienceLabel(levelForYears(y));
}
