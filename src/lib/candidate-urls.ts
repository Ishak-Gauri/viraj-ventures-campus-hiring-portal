// Candidate-facing URLs carry the role and the public Candidate ID, e.g.
//   /assessment/qa-engineer/VV26-GFPBBJ          instructions
//   /assessment/qa-engineer/VV26-GFPBBJ/take     the test
//   /assessment/qa-engineer/VV26-GFPBBJ/submitted
// The URL is only an address: access is still decided by the signed, httpOnly session cookie,
// so changing the ID in the address can never open another candidate's test.

/** "QA Engineer" → "qa-engineer", "Full-stack Developer" → "full-stack-developer". */
export function roleSlug(title: string | null | undefined): string {
  const s = (title ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  if (!s) return "test";
  // "take"/"submitted" are fixed paths under /assessment — never use them as a role slug.
  return s === "take" || s === "submitted" ? `${s}-role` : s;
}

export interface CandidatePaths {
  home: string;
  take: string;
  submitted: string;
}

export function candidatePaths(role: string, candidateId: string): CandidatePaths {
  const home = `/assessment/${encodeURIComponent(role)}/${encodeURIComponent(candidateId)}`;
  return { home, take: `${home}/take`, submitted: `${home}/submitted` };
}
