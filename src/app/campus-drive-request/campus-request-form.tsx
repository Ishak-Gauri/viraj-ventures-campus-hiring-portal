"use client";

import { useActionState } from "react";
import {
  Building2,
  CheckCircle2,
  GraduationCap,
  Send,
  UserRound,
} from "lucide-react";
import {
  Field,
  FormAlert,
  Input,
  Select,
  Textarea,
} from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  CAMPUS_MODES,
  MAX_GRADUATION_YEARS,
  type CampusField,
} from "@/lib/campus-request";
import { submitCampusRequest, type CampusFormState } from "./actions";

/** Max passing-out years a college can list in one request (e.g. 2026,2027,2028). Same limit as the server. */
const MAX_YEARS = MAX_GRADUATION_YEARS;

/**
 * Keeps the caret where the person is typing after we clean the text.
 * `clean` receives the raw text and returns the allowed text.
 */
function filterInput(el: HTMLInputElement, clean: (raw: string) => string) {
  const raw = el.value;
  const next = clean(raw);
  if (raw === next) return;
  const caret = el.selectionStart ?? raw.length;
  const removedBeforeCaret = Math.max(0, raw.length - next.length);
  el.value = next;
  const pos = Math.max(0, Math.min(next.length, caret - removedBeforeCaret));
  el.setSelectionRange(pos, pos);
}

/**
 * Passing-out year(s): only digits and commas. Every year is exactly 4 digits at most;
 * more years can be added after a comma, e.g. "2026,2027".
 */
function cleanYears(raw: string): string {
  const parts = raw
    .replace(/[^\d,]/g, "")
    .split(",")
    .map((p) => p.slice(0, 4))
    .slice(0, MAX_YEARS);
  return parts.join(",");
}

/**
 * Mobile number: digits only, at most 10, and the first digit must be 6, 7, 8 or 9.
 * A pasted "+91 98765 43210", "919876543210" or "098765 43210" becomes "9876543210".
 */
function cleanMobile(raw: string): string {
  let d = raw.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  while (d && !/[6-9]/.test(d[0])) d = d.slice(1); // must start with 6, 7, 8 or 9
  return d.slice(0, 10);
}

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Building2;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <legend className="sr-only">{title}</legend>
      <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 ring-1 ring-brand-200">
          <Icon className="h-4 w-4 text-brand-700" aria-hidden />
        </span>
        {title}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </fieldset>
  );
}

export function CampusRequestForm({ year }: { year: number }) {
  const [state, action] = useActionState<CampusFormState, FormData>(
    submitCampusRequest,
    {},
  );
  const f = state.fields ?? {};
  const v = state.values ?? {};
  const err = (k: CampusField) => f[k];
  const inv = (k: CampusField) =>
    f[k] ? { "aria-invalid": true as const } : {};

  if (state.ok) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 sm:p-8">
        <CheckCircle2 className="h-10 w-10 text-emerald-600" aria-hidden />
        <h2 className="mt-3 text-xl font-semibold text-slate-900">
          Thank you — request received
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-700">
          Our recruitment team will contact you within 2 working days to plan
          the campus drive. A confirmation has been sent to your e-mail.
        </p>
        {state.reference && state.reference !== "RECEIVED" && (
          <p className="mt-4 inline-flex rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-emerald-200">
            Reference{" "}
            <b className="ml-1.5 font-mono tracking-widest">
              {state.reference}
            </b>
          </p>
        )}
      </div>
    );
  }

  return (
    <form action={action} className="space-y-5" noValidate>
      {state.error && <FormAlert>{state.error}</FormAlert>}

      {/* Honeypot: hidden from people, bots fill it */}
      <div
        className="absolute left-[9999px] h-0 w-0 overflow-hidden"
        aria-hidden
      >
        <label>
          Fax{" "}
          <input
            type="text"
            name="company_fax"
            tabIndex={-1}
            autoComplete="off"
          />
        </label>
      </div>

      <Section icon={Building2} title="College">
        <Field
          label="College / university name"
          htmlFor="collegeName"
          required
          error={err("collegeName")}
          className="sm:col-span-2"
        >
          <Input
            id="collegeName"
            name="collegeName"
            defaultValue={v.collegeName}
            maxLength={160}
            required
            placeholder="e.g. Quantum University"
            {...inv("collegeName")}
          />
        </Field>
        <Field label="City" htmlFor="city" required error={err("city")}>
          <Input
            id="city"
            name="city"
            defaultValue={v.city}
            maxLength={80}
            required
            placeholder="e.g. Roorkee"
            {...inv("city")}
          />
        </Field>
        <Field label="State" htmlFor="state" required error={err("state")}>
          <Input
            id="state"
            name="state"
            defaultValue={v.state}
            maxLength={80}
            required
            placeholder="e.g. Uttarakhand"
            {...inv("state")}
          />
        </Field>
        <Field
          label="College website"
          htmlFor="website"
          error={err("website")}
          hint="Optional"
          className="sm:col-span-2"
        >
          <Input
            id="website"
            name="website"
            defaultValue={v.website}
            maxLength={200}
            placeholder="www.college.ac.in"
            {...inv("website")}
          />
        </Field>
      </Section>

      <Section icon={UserRound} title="Placement coordinator">
        <Field
          label="Full name"
          htmlFor="coordinatorName"
          required
          error={err("coordinatorName")}
        >
          <Input
            id="coordinatorName"
            name="coordinatorName"
            defaultValue={v.coordinatorName}
            maxLength={120}
            required
            autoComplete="name"
            {...inv("coordinatorName")}
          />
        </Field>
        <Field
          label="Designation"
          htmlFor="designation"
          required
          error={err("designation")}
        >
          <Input
            id="designation"
            name="designation"
            defaultValue={v.designation}
            maxLength={80}
            required
            placeholder="Training & Placement Officer"
            {...inv("designation")}
          />
        </Field>
        <Field
          label="Official e-mail"
          htmlFor="email"
          required
          error={err("email")}
        >
          <Input
            id="email"
            name="email"
            type="email"
            defaultValue={v.email}
            maxLength={120}
            required
            autoComplete="email"
            placeholder="tpo@college.ac.in"
            {...inv("email")}
          />
        </Field>
        <Field
          label="Mobile number"
          htmlFor="phone"
          required
          error={err("phone")}
          hint="10 digits, starting with 6, 7, 8 or 9"
        >
          <Input
            id="phone"
            name="phone"
            type="tel"
            inputMode="numeric"
            defaultValue={v.phone}
            maxLength={16}
            required
            autoComplete="tel"
            placeholder="9876543210"
            onInput={(e) => filterInput(e.currentTarget, cleanMobile)}
            {...inv("phone")}
          />
        </Field>
      </Section>

      <Section icon={GraduationCap} title="Students & drive">
        <Field
          label="Eligible students (approx.)"
          htmlFor="studentsCount"
          required
          error={err("studentsCount")}
        >
          <Input
            id="studentsCount"
            name="studentsCount"
            type="number"
            min={1}
            defaultValue={v.studentsCount}
            required
            placeholder="e.g. 250"
            {...inv("studentsCount")}
          />
        </Field>
        <Field
          label="Passing-out year(s)"
          htmlFor="graduationYears"
          required
          error={err("graduationYears")}
          hint="4-digit year. For more than one year, separate with a comma, e.g. 2026,2027"
        >
          <Input
            id="graduationYears"
            name="graduationYears"
            inputMode="numeric"
            defaultValue={v.graduationYears}
            maxLength={MAX_YEARS * 5 - 1}
            required
            placeholder={`e.g. ${year + 1} or ${year + 1},${year + 2}`}
            onInput={(e) => filterInput(e.currentTarget, cleanYears)}
            {...inv("graduationYears")}
          />
        </Field>
        <Field
          label="Courses / branches"
          htmlFor="courses"
          required
          error={err("courses")}
          className="sm:col-span-2"
        >
          <Input
            id="courses"
            name="courses"
            defaultValue={v.courses}
            maxLength={300}
            required
            placeholder="e.g. B.Tech (CSE, IT, ECE), MCA, MBA"
            {...inv("courses")}
          />
        </Field>
        <Field
          label="Preferred drive dates"
          htmlFor="preferredDates"
          hint="Optional"
          error={err("preferredDates")}
        >
          <Input
            id="preferredDates"
            name="preferredDates"
            defaultValue={v.preferredDates}
            maxLength={120}
            placeholder="e.g. 2nd week of January"
          />
        </Field>
        <Field label="Drive mode" htmlFor="mode">
          <Select id="mode" name="mode" defaultValue={v.mode || "EITHER"}>
            {CAMPUS_MODES.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field
          label="Job roles you are interested in"
          htmlFor="rolesInterested"
          hint="Optional"
          className="sm:col-span-2"
        >
          <Input
            id="rolesInterested"
            name="rolesInterested"
            defaultValue={v.rolesInterested}
            maxLength={300}
            placeholder="e.g. Full-stack Developer, QA Engineer, Sales Executive"
          />
        </Field>
        <Field
          label="Message"
          htmlFor="message"
          hint="Optional — anything we should know"
          className="sm:col-span-2"
        >
          <Textarea
            id="message"
            name="message"
            rows={4}
            defaultValue={v.message}
            maxLength={1000}
          />
        </Field>
      </Section>

      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500">
          We use these details only to plan the campus drive with your college.
        </p>
        <SubmitButton size="lg" pendingText="Sending…">
          <Send className="h-4 w-4" aria-hidden /> Send request
        </SubmitButton>
      </div>
    </form>
  );
}
