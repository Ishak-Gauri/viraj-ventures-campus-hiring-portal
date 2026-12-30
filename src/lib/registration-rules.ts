// Candidate registration rules — ONE source used by the form (instant messages, input filters)
// and by the server (zod schema in validators.ts). Pure functions: no imports, safe in the browser.

export type RegField =
  | "fullName"
  | "rollNumber"
  | "email"
  | "mobile"
  | "college"
  | "course"
  | "specialization"
  | "graduationYear";

const collapse = (s: string) => s.replace(/\s+/g, " ").trim();
const LETTER = /\p{L}/u;

/** Characters allowed while typing (anything else is removed as the candidate types). */
export const INPUT_FILTERS: Partial<Record<RegField, (s: string) => string>> = {
  fullName: (s) => s.replace(/[^\p{L}\p{M} .'-]/gu, ""),

  // Roll number: allow English letters, digits and hyphen only.
  rollNumber: (s) => s.replace(/[^a-zA-Z0-9-]/g, ""),

  mobile: (s) => s.replace(/[^\d+ -]/g, ""),
  email: (s) => s.replace(/\s/g, ""),
  college: (s) => s.replace(/[^\p{L}\p{M}0-9 .,&()'/-]/gu, ""),
  course: (s) => s.replace(/[^\p{L}\p{M}0-9 .()&/-]/gu, ""),
  specialization: (s) => s.replace(/[^\p{L}\p{M}0-9 .,()&/-]/gu, ""),
};

/** Normalised value that is stored (same on client and server). */
export function normalize(field: RegField, raw: string): string {
  const v = collapse(String(raw ?? ""));

  switch (field) {
    case "email":
      return v.replace(/\s/g, "").toLowerCase();

    case "mobile": {
      // Accept "+91 98765 43210", "098765-43210", "919876543210" → "9876543210"
      let d = v.replace(/[\s-]/g, "");
      if (d.startsWith("+91")) d = d.slice(3);
      else if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
      else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
      return d;
    }

    case "rollNumber":
      // Remove spaces and store roll numbers in uppercase.
      return v.replace(/\s/g, "").toUpperCase();

    default:
      return v;
  }
}

/** Error message for a value, or null when it is valid. `value` should already be normalised. */
export function validateField(
  field: RegField,
  value: string,
  opts: { required?: boolean; now?: Date } = {},
): string | null {
  const v = value ?? "";
  // Every field is required, including specialization.
  const required = opts.required ?? true;

  if (!v) return required ? REQUIRED[field] : null;

  switch (field) {
    case "fullName":
      if (v.length < 2 || v.length > 80)
        return "Full name must be 2–80 characters.";
      if (!/^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u.test(v))
        return "Use letters only in your name (spaces, dot, apostrophe and hyphen are allowed). No numbers or symbols.";
      if ((v.match(/\p{L}/gu) ?? []).length < 2)
        return "Enter your real full name.";
      return null;

    case "rollNumber":
      // Letters, digits and hyphens only. No minimum length: any number of digits is fine.
      if (!/^[A-Z0-9-]+$/.test(v)) {
        return "Roll number can contain letters, digits and hyphen (-) only.";
      }

      if (v.length > 50) {
        return "Roll number can be at most 50 characters.";
      }

      if (/^0+$/.test(v)) {
        return "Enter your actual roll number.";
      }

      return null;

    case "email":
      if (v.length > 120) return "Email is too long.";
      if (
        !/^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(v) ||
        v.includes("..")
      )
        return "Enter a valid email address, e.g. name@gmail.com";
      return null;

    case "mobile":
      if (!/^[0-9]{10}$/.test(v))
        return "Enter a 10-digit Indian mobile number (you may add +91).";
      if (!/^[6-9]/.test(v))
        return "Indian mobile numbers start with 6, 7, 8 or 9.";
      if (/^(\d)\1{9}$/.test(v)) return "Enter your actual mobile number.";
      return null;

    case "college":
      if (v.length < 3 || v.length > 150)
        return "College name must be 3–150 characters.";
      if (!/^[\p{L}\p{M}0-9 .,&()'/-]+$/u.test(v) || !LETTER.test(v))
        return "College name can have letters, numbers, spaces and . , & ( ) ' / - only.";
      return null;

    case "course":
      if (v.length < 2 || v.length > 60)
        return "Course must be 2–60 characters, e.g. B.Tech";
      if (!/^[\p{L}\p{M}0-9 .()&/-]+$/u.test(v) || !LETTER.test(v))
        return "Course can have letters, numbers, spaces and . ( ) & / - only, e.g. B.Tech";
      return null;

    case "specialization":
      if (v.length > 80) return "Specialization must be at most 80 characters.";
      if (!/^[\p{L}\p{M}0-9 .,()&/-]+$/u.test(v) || !LETTER.test(v))
        return "Specialization can have letters, numbers, spaces and . , ( ) & / - only.";
      return null;

    case "graduationYear": {
      const y = Number(v);
      const now = (opts.now ?? new Date()).getFullYear();

      if (!Number.isInteger(y)) return "Select your graduation year.";
      // Wide window so experienced candidates can apply; each drive can narrow it to its own years.
      if (y < now - 30 || y > now + 6)
        return `Graduation year must be between ${now - 30} and ${now + 6}.`;

      return null;
    }
  }
}

const REQUIRED: Record<RegField, string> = {
  fullName: "Enter your full name.",
  rollNumber: "Enter your roll number.",
  email: "Enter your email address.",
  mobile: "Enter your mobile number.",
  college: "Enter your college / university.",
  course: "Enter your course.",
  specialization: "Enter your specialization.",
  graduationYear: "Select your graduation year.",
};

/** Validate a whole form. Returns { field: message } for every invalid field. */
export function validateRegistration(
  values: Partial<Record<RegField, string>>,
  now?: Date,
): Partial<Record<RegField, string>> {
  const out: Partial<Record<RegField, string>> = {};

  for (const f of Object.keys(REQUIRED) as RegField[]) {
    const msg = validateField(f, normalize(f, values[f] ?? ""), { now });
    if (msg) out[f] = msg;
  }

  return out;
}

/** Custom (drive-specific) answers: plain text, no control characters or HTML brackets. */
export function cleanExtra(v: string): string {
  return collapse(
    String(v ?? "").replace(/[\u0000-\u001f\u007f<>]/g, ""),
  ).slice(0, 500);
}

const SMALL_WORDS = new Set(["of", "and", "for", "the", "in", "at", "on", "to", "de"]);

/**
 * One spelling for a college / institute name, however it was typed:
 * "QUANTUM UNIVERSITY", "quantum university", "qUantum University" → "Quantum University".
 * Short all-capital words stay as typed (IIT, NIT, SRM, KIIT), so do names like "McGill";
 * "of / and / for / the …" stay small inside the name ("University of Delhi").
 */
export function tidyName(raw: string): string {
  const words = collapse(String(raw ?? "")).split(" ").filter(Boolean);
  return words
    .map((w, i) => {
      const letters = w.replace(/[^\p{L}]/gu, "");
      if (!letters) return w; // numbers, "&", "-"
      if (i > 0 && SMALL_WORDS.has(w.toLowerCase())) return w.toLowerCase();
      const shortForm = /^\p{L}+\.$/u.test(w); // "ST." / "DR." → "St." / "Dr."
      if (!shortForm && letters.length >= 2 && letters.length <= 4 && letters === letters.toUpperCase()) return w; // IIT, NIT, SRM, G.L.
      if (/^\p{Lu}/u.test(w) && /\p{Ll}/u.test(w) && /\p{Ll}\p{Lu}/u.test(w)) return w; // McGill, DePaul
      return w
        .split(/([-'’.])/)
        .map((part) => (part.length > 1 || /\p{L}/u.test(part) ? part.charAt(0).toUpperCase() + part.slice(1).toLowerCase() : part))
        .join("")
        .replace(/(['’])S\b/g, "$1s"); // Xavier's, not Xavier'S
    })
    .join(" ");
}

/** Same name for comparing: case, extra spaces and full stops do not matter. */
export const nameKey = (s: string) => collapse(String(s ?? "")).toLowerCase().replace(/[.]/g, "");
