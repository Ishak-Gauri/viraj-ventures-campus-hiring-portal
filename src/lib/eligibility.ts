// Drive eligibility helpers for graduation year and work experience.
// Pure functions: no imports from the server, safe in the browser and in tests.
import { experienceLabel } from "./experience-levels";

/** Any graduation year must fall in this window around today (the drive can narrow it). */
export const GRAD_YEARS_BACK = 30;
export const GRAD_YEARS_AHEAD = 6;

/** Years the admin can pick from on the drive form (newest first). */
export function adminYearChoices(now = new Date()): number[] {
  const y = now.getFullYear();
  return yearRange(y + 5, y - 25);
}

/** Inclusive list of years between two values, newest first. */
export function yearRange(a: number, b: number): number[] {
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return Array.from({ length: hi - lo + 1 }, (_, i) => hi - i);
}

/** Years shown to the candidate: the drive's list, or a wide default (newest first). */
export function candidateYearChoices(driveYears: number[], now = new Date()): number[] {
  if (driveYears.length) return [...new Set(driveYears)].sort((a, b) => b - a);
  const y = now.getFullYear();
  return yearRange(y + 4, y - 20);
}

/** "2024–2027" for a run of years, "2019, 2022, 2024" otherwise. */
export function yearsText(years: number[]): string {
  const s = [...new Set(years)].sort((a, b) => a - b);
  if (!s.length) return "Any year";
  const contiguous = s.length > 2 && s.every((y, i) => i === 0 || y === s[i - 1] + 1);
  return contiguous ? `${s[0]}–${s[s.length - 1]}` : s.join(", ");
}

/** True when the list is one unbroken run of years (shown as a From–To range on the form). */
export function isYearRun(years: number[]): boolean {
  const s = [...new Set(years)].sort((a, b) => a - b);
  return s.length > 0 && s.every((y, i) => i === 0 || y === s[i - 1] + 1);
}

export function clampYears(n: number): number {
  return Math.max(0, Math.min(10, Math.round(n)));
}

/** Candidate-facing text for the drive's experience rule, or null when there is no rule. */
export function experienceRuleText(min: number | null | undefined, max: number | null | undefined): string | null {
  const lo = min ?? 0;
  const hi = max ?? null;
  if (lo === 0 && hi === null) return null;
  if (hi === 0) return "Freshers only";
  if (hi === null) return `${experienceLabel(`Y${lo}`)} or more`;
  if (hi === 10) return lo === 0 ? "Any experience" : `${experienceLabel(`Y${lo}`)} or more`;
  if (lo === hi) return lo === 0 ? "Freshers only" : `${experienceLabel(`Y${lo}`)}`;
  return `${lo === 0 ? "Fresher" : lo} to ${hi} years`;
}

/** Null when the candidate's years fit the rule, otherwise a message for them. `forWhat` names the drive or role. */
export function experienceProblem(
  years: number,
  min: number | null | undefined,
  max: number | null | undefined,
  forWhat = "this drive",
): string | null {
  const lo = min ?? 0;
  const hi = max ?? 10;
  if (years >= lo && years <= hi) return null;
  return `Not eligible. Experience needed for ${forWhat}: ${experienceRuleText(min, max) ?? "a different level"}.`;
}

type ExpSource = { minExperienceYears?: number | null; maxExperienceYears?: number | null };

/** True when a job role has its own experience rule (otherwise the drive's rule applies). */
export function hasOwnExperience(role: ExpSource | null | undefined): boolean {
  return !!role && (role.minExperienceYears != null || role.maxExperienceYears != null);
}

/** The experience rule for a candidate: the chosen role's own rule when it has one, else the drive's. */
export function effectiveExperience(drive: ExpSource, role?: ExpSource | null): { min: number | null; max: number | null } {
  const src = hasOwnExperience(role) ? role! : drive;
  return { min: src.minExperienceYears ?? null, max: src.maxExperienceYears ?? null };
}
