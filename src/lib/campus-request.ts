// Campus drive request from a college placement coordinator.
// Pure validation (no database) so the public form, the server action and tests share one set of rules.
import { cleanExtra, normalize, tidyName, validateField } from "./registration-rules";

export const CAMPUS_MODES = [
  { value: "ON_CAMPUS", label: "On campus (we visit the college)" },
  { value: "VIRTUAL", label: "Online / virtual drive" },
  { value: "EITHER", label: "Either is fine" },
] as const;

export const CAMPUS_STATUSES = [
  { value: "NEW", label: "New", tone: "amber" },
  { value: "CONTACTED", label: "Contacted", tone: "violet" },
  { value: "SCHEDULED", label: "Drive scheduled", tone: "green" },
  { value: "CLOSED", label: "Closed", tone: "slate" },
  // Choosing this e-mails the coordinator that the request was not accepted.
  { value: "DECLINED", label: "Not accepted", tone: "red" },
] as const;
export type CampusStatus = (typeof CAMPUS_STATUSES)[number]["value"];

export const CAMPUS_FIELDS = [
  "collegeName",
  "city",
  "state",
  "coordinatorName",
  "designation",
  "email",
  "phone",
  "website",
  "studentsCount",
  "courses",
  "graduationYears",
  "preferredDates",
  "mode",
  "rolesInterested",
  "message",
] as const;
export type CampusField = (typeof CAMPUS_FIELDS)[number];

export interface CampusRequestInput {
  collegeName: string;
  city: string;
  state: string;
  coordinatorName: string;
  designation: string;
  email: string;
  phone: string;
  website: string | null;
  studentsCount: number;
  courses: string;
  graduationYears: string;
  preferredDates: string | null;
  mode: "ON_CAMPUS" | "VIRTUAL" | "EITHER";
  rolesInterested: string | null;
  message: string | null;
}

/** Most passing-out years one request can list (keep in sync with MAX_YEARS in campus-request-form.tsx). */
export const MAX_GRADUATION_YEARS = 6;

const text = (v: unknown, max: number) =>
  cleanExtra(String(v ?? "")).slice(0, max);
const PLACE = /^[\p{L}\p{M} .'&(),-]{2,80}$/u;

/** Validate + clean the form. Returns every problem at once (field → message). */
export function validateCampusRequest(
  raw: Record<string, unknown>,
  now = new Date(),
): {
  data: CampusRequestInput | null;
  errors: Partial<Record<CampusField, string>>;
} {
  const e: Partial<Record<CampusField, string>> = {};
  const get = (k: CampusField, max = 120) => text(raw[k], max);

  const collegeName = tidyName(get("collegeName", 160)); // "QUANTUM" / "qUantum" → "Quantum"
  const collegeErr = validateField(
    "college",
    normalize("college", collegeName),
    { now },
  );
  if (collegeErr) e.collegeName = collegeErr.replace(/college/i, "College");

  const city = get("city", 80);
  if (!city) e.city = "Enter the city.";
  else if (!PLACE.test(city))
    e.city = "City can contain letters and spaces only.";
  const state = get("state", 80);
  if (!state) e.state = "Enter the state.";
  else if (!PLACE.test(state))
    e.state = "State can contain letters and spaces only.";

  const coordinatorName = normalize("fullName", get("coordinatorName"));
  const nameErr = validateField("fullName", coordinatorName, { now });
  if (nameErr)
    e.coordinatorName = nameErr.replace(
      /your (full )?name/i,
      "the coordinator's name",
    );
  const designation = get("designation", 80);
  if (designation.length < 2)
    e.designation = "Enter the designation, e.g. Training & Placement Officer.";

  const email = normalize("email", get("email"));
  const emailErr = validateField("email", email, { now });
  if (emailErr) e.email = emailErr;

  // Mobile: exactly 10 digits, starting with 6, 7, 8 or 9 (a pasted +91 / 0 prefix is removed by normalize).
  const phone = normalize("mobile", get("phone", 20));
  const phoneErr = validateField("mobile", phone, { now });
  if (phoneErr)
    e.phone = "Enter a 10-digit mobile number starting with 6, 7, 8 or 9.";

  let website: string | null = get("website", 200) || null;
  if (website) {
    if (!/^https?:\/\//i.test(website)) website = `https://${website}`;
    try {
      const u = new URL(website);
      if (!u.hostname.includes(".")) throw new Error("bad");
      website = u.toString().replace(/\/$/, "");
    } catch {
      e.website = "Enter a valid website, e.g. www.college.ac.in";
    }
  }

  const n = Number(String(raw.studentsCount ?? "").replace(/[,\s]/g, ""));
  if (!Number.isInteger(n) || n < 1)
    e.studentsCount = "Enter the approximate number of eligible students.";
  else if (n > 100000) e.studentsCount = "That number looks too large.";

  const courses = get("courses", 300);
  if (courses.length < 2)
    e.courses = "Enter the courses / branches, e.g. B.Tech CSE, MBA.";

  // Passing-out year(s): every year must be exactly 4 digits; several years are separated by commas,
  // e.g. "2026,2027". ("20267" or "202" is rejected instead of being silently trimmed.)
  const graduationYears = get("graduationYears", 60);
  const yearParts = graduationYears
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  const years = [...new Set(yearParts)];
  if (!yearParts.length)
    e.graduationYears = "Enter the passing-out year(s), e.g. 2027.";
  else if (yearParts.some((y) => !/^\d{4}$/.test(y)))
    e.graduationYears =
      "Each year must be exactly 4 digits. For more than one year, separate them with a comma, e.g. 2026,2027.";
  else if (years.length > MAX_GRADUATION_YEARS)
    e.graduationYears = `You can list at most ${MAX_GRADUATION_YEARS} years.`;
  else if (
    years.some(
      (y) =>
        Number(y) < now.getFullYear() - 5 || Number(y) > now.getFullYear() + 5,
    )
  )
    e.graduationYears = `Years must be between ${now.getFullYear() - 5} and ${now.getFullYear() + 5}.`;

  const preferredDates = get("preferredDates", 120) || null;
  const modeRaw = String(raw.mode ?? "EITHER");
  const mode = (
    CAMPUS_MODES.some((m) => m.value === modeRaw) ? modeRaw : "EITHER"
  ) as CampusRequestInput["mode"];
  const rolesInterested = get("rolesInterested", 300) || null;
  const message = text(raw.message, 1000) || null;

  if (Object.keys(e).length) return { data: null, errors: e };
  return {
    data: {
      collegeName: normalize("college", collegeName),
      city,
      state,
      coordinatorName,
      designation,
      email,
      phone,
      website,
      studentsCount: n,
      courses,
      graduationYears: years.join(", "),
      preferredDates,
      mode,
      rolesInterested,
      message,
    },
    errors: {},
  };
}

export const modeLabel = (m: string) =>
  CAMPUS_MODES.find((x) => x.value === m)?.label ?? m;
export const statusLabel = (s: string) =>
  CAMPUS_STATUSES.find((x) => x.value === s)?.label ?? s;
