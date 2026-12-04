// Pure helpers (no database) — kept separate so they can be unit-tested anywhere.
import { createHash } from "node:crypto";

const IST_OFFSET_MS = 5.5 * 3600_000;

/** Start of the current day / month in India time, as a UTC Date. Budgets reset at IST midnight. */
export function periodStartsIST(now = Date.now()) {
  const ist = new Date(now + IST_OFFSET_MS);
  const day = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_OFFSET_MS;
  const month = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - IST_OFFSET_MS;
  return { day: new Date(day), month: new Date(month) };
}

/** SHA-256 over a canonical JSON form (keys sorted, case/space-insensitive strings, empty values dropped). */
export function fingerprint(value: unknown): string {
  const canon = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(canon);
    if (v && typeof v === "object")
      return Object.fromEntries(
        Object.entries(v as Record<string, unknown>)
          .filter(([, x]) => x !== undefined && x !== null && x !== "")
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([k, x]) => [k, canon(x)]),
      );
    if (typeof v === "string") return v.trim().replace(/\s+/g, " ").toLowerCase();
    return v;
  };
  return createHash("sha256").update(JSON.stringify(canon(value))).digest("hex");
}
