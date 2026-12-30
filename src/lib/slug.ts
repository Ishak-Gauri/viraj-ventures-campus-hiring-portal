/** Pure slug helpers (no database) — shared by server code and tests. */

/** "Sales Manager Assessment!" → "sales-manager-assessment" (a–z, 0–9 and single hyphens, at most 70 characters). */
export function slugify(text: string, max = 70): string {
  const s = String(text ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
  return s;
}

/** Slug for a test paper before making it unique: title + "-v2" for version 2 onwards. "new" is a page of its own. */
export function assessmentSlugBase(title: string, version = 1): string {
  let s = slugify(title) || "test-paper";
  if (version > 1) s += `-v${version}`;
  return s === "new" ? "new-test" : s;
}
