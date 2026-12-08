"use client";

import { useActionState } from "react";
import { Building2, CheckCircle2, GraduationCap, Send, UserRound } from "lucide-react";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { CAMPUS_MODES, type CampusField } from "@/lib/campus-request";
import { submitCampusRequest, type CampusFormState } from "./actions";

function Section({ icon: Icon, title, children }: { icon: typeof Building2; title: string; children: React.ReactNode }) {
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
  const [state, action] = useActionState<CampusFormState, FormData>(submitCampusRequest, {});
  const f = state.fields ?? {};
  const v = state.values ?? {};
  const err = (k: CampusField) => f[k];
  const inv = (k: CampusField) => (f[k] ? { "aria-invalid": true as const } : {});

  if (state.ok) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 sm:p-8">
        <CheckCircle2 className="h-10 w-10 text-emerald-600" aria-hidden />
        <h2 className="mt-3 text-xl font-semibold text-slate-900">Thank you — request received</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-700">
          Our recruitment team will contact you within 2 working days to plan the campus drive. A confirmation has been sent to your e-mail.
        </p>
        {state.reference && state.reference !== "RECEIVED" && (
          <p className="mt-4 inline-flex rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-emerald-200">
            Reference <b className="ml-1.5 font-mono tracking-widest">{state.reference}</b>
          </p>
        )}
      </div>
    );
  }

  return (
    <form action={action} className="space-y-5" noValidate>
      {state.error && <FormAlert>{state.error}</FormAlert>}

      {/* Honeypot: hidden from people, bots fill it */}
      <div className="absolute -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden>
        <label>
          Fax <input type="text" name="company_fax" tabIndex={-1} autoComplete="off" />
        </label>
      </div>

      <Section icon={Building2} title="College">
        <Field label="College / university name" htmlFor="collegeName" required error={err("collegeName")} className="sm:col-span-2">
          <Input id="collegeName" name="collegeName" defaultValue={v.collegeName} maxLength={160} required placeholder="e.g. Quantum University" {...inv("collegeName")} />
        </Field>
        <Field label="City" htmlFor="city" required error={err("city")}>
          <Input id="city" name="city" defaultValue={v.city} maxLength={80} required placeholder="e.g. Roorkee" {...inv("city")} />
        </Field>
        <Field label="State" htmlFor="state" required error={err("state")}>
          <Input id="state" name="state" defaultValue={v.state} maxLength={80} required placeholder="e.g. Uttarakhand" {...inv("state")} />
        </Field>
        <Field label="College website" htmlFor="website" error={err("website")} hint="Optional" className="sm:col-span-2">
          <Input id="website" name="website" defaultValue={v.website} maxLength={200} placeholder="www.college.ac.in" {...inv("website")} />
        </Field>
      </Section>

      <Section icon={UserRound} title="Placement coordinator">
        <Field label="Full name" htmlFor="coordinatorName" required error={err("coordinatorName")}>
          <Input id="coordinatorName" name="coordinatorName" defaultValue={v.coordinatorName} maxLength={120} required autoComplete="name" {...inv("coordinatorName")} />
        </Field>
        <Field label="Designation" htmlFor="designation" required error={err("designation")}>
          <Input id="designation" name="designation" defaultValue={v.designation} maxLength={80} required placeholder="Training & Placement Officer" {...inv("designation")} />
        </Field>
        <Field label="Official e-mail" htmlFor="email" required error={err("email")}>
          <Input id="email" name="email" type="email" defaultValue={v.email} maxLength={120} required autoComplete="email" placeholder="tpo@college.ac.in" {...inv("email")} />
        </Field>
        <Field label="Mobile number" htmlFor="phone" required error={err("phone")}>
          <Input id="phone" name="phone" type="tel" inputMode="tel" defaultValue={v.phone} maxLength={16} required autoComplete="tel" placeholder="+91 98765 43210" {...inv("phone")} />
        </Field>
      </Section>

      <Section icon={GraduationCap} title="Students & drive">
        <Field label="Eligible students (approx.)" htmlFor="studentsCount" required error={err("studentsCount")}>
          <Input id="studentsCount" name="studentsCount" type="number" min={1} defaultValue={v.studentsCount} required placeholder="e.g. 250" {...inv("studentsCount")} />
        </Field>
        <Field label="Passing-out year(s)" htmlFor="graduationYears" required error={err("graduationYears")}>
          <Input id="graduationYears" name="graduationYears" defaultValue={v.graduationYears} maxLength={60} required placeholder={`e.g. ${year + 1}`} {...inv("graduationYears")} />
        </Field>
        <Field label="Courses / branches" htmlFor="courses" required error={err("courses")} className="sm:col-span-2">
          <Input id="courses" name="courses" defaultValue={v.courses} maxLength={300} required placeholder="e.g. B.Tech (CSE, IT, ECE), MCA, MBA" {...inv("courses")} />
        </Field>
        <Field label="Preferred drive dates" htmlFor="preferredDates" hint="Optional" error={err("preferredDates")}>
          <Input id="preferredDates" name="preferredDates" defaultValue={v.preferredDates} maxLength={120} placeholder="e.g. 2nd week of January" />
        </Field>
        <Field label="Drive mode" htmlFor="mode">
          <Select id="mode" name="mode" defaultValue={v.mode || "EITHER"}>
            {CAMPUS_MODES.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Job roles you are interested in" htmlFor="rolesInterested" hint="Optional" className="sm:col-span-2">
          <Input id="rolesInterested" name="rolesInterested" defaultValue={v.rolesInterested} maxLength={300} placeholder="e.g. Full-stack Developer, QA Engineer, Sales Executive" />
        </Field>
        <Field label="Message" htmlFor="message" hint="Optional — anything we should know" className="sm:col-span-2">
          <Textarea id="message" name="message" rows={4} defaultValue={v.message} maxLength={1000} />
        </Field>
      </Section>

      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate-500">We use these details only to plan the campus drive with your college.</p>
        <SubmitButton size="lg" pendingText="Sending…">
          <Send className="h-4 w-4" aria-hidden /> Send request
        </SubmitButton>
      </div>
    </form>
  );
}
