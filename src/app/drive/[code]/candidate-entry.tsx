"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { ProctorNotice } from "@/components/proctor-notice";
import { Button } from "@/components/ui/button";
import {
  Checkbox,
  Field,
  FormAlert,
  Input,
  Select,
} from "@/components/ui/form";
import type { DriveCustomField } from "@/lib/types";
import {
  EXPERIENCE_LEVELS,
  experienceLabel,
  experienceYears,
} from "@/lib/experience-levels";
import {
  candidateYearChoices,
  experienceProblem,
  experienceRuleText,
} from "@/lib/eligibility";
import { normalize, validateField } from "@/lib/registration-rules";

interface Props {
  driveCode: string;
  colleges: string[];
  courses: string[];
  graduationYears: number[];
  minExperienceYears?: number | null;
  maxExperienceYears?: number | null;
  customFields: DriveCustomField[];
  tabRule: string | null;
  roles: {
    id: string;
    title: string;
    duration?: number | null;
    questions?: number | null;
    /** Experience rule for this role (its own, or the drive's) */
    expMin?: number | null;
    expMax?: number | null;
  }[];
  /** Editing an existing registration ("Back — edit my details" from the instructions page). */
  editing?: boolean;
  initial?: {
    roleId: string;
    fullName: string;
    email: string;
    mobile: string;
    college: string;
    course: string;
    specialization: string;
    rollNumber: string;
    graduationYear: string;
    experienceYears: string;
    extra: Record<string, string>;
  };
}

type Errors = Record<string, string>;

export function CandidateEntry({
  driveCode,
  colleges,
  courses,
  graduationYears,
  minExperienceYears = null,
  maxExperienceYears = null,
  customFields,
  tabRule,
  roles,
  editing = false,
  initial,
}: Props) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);

  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const years = candidateYearChoices(graduationYears);
  // The experience rule follows the chosen job role (each role can have its own).
  const [roleId, setRoleId] = useState(
    initial?.roleId && roles.some((r) => r.id === initial.roleId)
      ? initial.roleId
      : roles.length === 1
        ? roles[0].id
        : "",
  );
  const chosen = roles.find((r) => r.id === roleId);
  const expMin = chosen ? (chosen.expMin ?? null) : minExperienceYears;
  const expMax = chosen ? (chosen.expMax ?? null) : maxExperienceYears;
  const expRule = experienceRuleText(expMin, expMax);
  const rolesDiffer =
    roles.length > 1 &&
    new Set(roles.map((r) => `${r.expMin}-${r.expMax}`)).size > 1;

  // Normalize roll numbers by removing leading zeros.
  function normalizeRollNumber(value: string) {
    const normalized = value.trim().toUpperCase();

    if (/^\d+$/.test(normalized)) {
      return normalized.replace(/^0+/, "") || "0";
    }

    return normalized;
  }
  // Clear the error when the user edits the corresponding field.
  function clearFieldError(key: string) {
    setErrors((prev) => {
      if (!prev[key]) return prev;

      const updated = { ...prev };
      delete updated[key];

      if (Object.keys(updated).length === 0) {
        setMessage(null);
      }

      return updated;
    });
  }

  // Roll number: allow letters, numbers and hyphen only.
  function handleRollNumberChange(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;

    const cursorPosition = input.selectionStart ?? input.value.length;

    // Allow A-Z, a-z, 0-9 and hyphen (-).
    const sanitizedValue = input.value.replace(/[^a-zA-Z0-9-]/g, "");

    if (input.value !== sanitizedValue) {
      const removedBeforeCursor = input.value
        .slice(0, cursorPosition)
        .replace(/[a-zA-Z0-9-]/g, "").length;

      input.value = sanitizedValue;

      const newPosition = Math.max(0, cursorPosition - removedBeforeCursor);

      input.setSelectionRange(newPosition, newPosition);
    }

    clearFieldError("rollNumber");
  }

  // Scroll and focus the first field containing an error.
  function focusFirstError(errorFields: Errors) {
    // First field with an error in the order it appears on the form
    const names = Array.from(formRef.current?.elements ?? [])
      .map((el) => (el as HTMLInputElement).name)
      .filter(Boolean);
    const firstError =
      names.find((n) => errorFields[n]) ?? Object.keys(errorFields)[0];

    if (!firstError) return;

    requestAnimationFrame(() => {
      const field = formRef.current?.elements.namedItem(
        firstError,
      ) as HTMLElement | null;

      if (field) {
        field.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });

        field.focus({ preventScroll: true });
      }
    });
  }

  // Validate form fields.
  function validateForm(fd: FormData): Errors {
    const validationErrors: Errors = {};

    const fullName = String(fd.get("fullName") ?? "").trim();
    const rollNumber = String(fd.get("rollNumber") ?? "").trim();
    const email = String(fd.get("email") ?? "").trim();
    const mobile = String(fd.get("mobile") ?? "").trim();
    const college = String(fd.get("college") ?? "").trim();
    const course = String(fd.get("course") ?? "").trim();
    const specialization = String(fd.get("specialization") ?? "").trim();

    const graduationYear = String(fd.get("graduationYear") ?? "").trim();

    const roleId = String(fd.get("roleId") ?? "").trim();

    // Job role
    if (roles.length > 0 && !roleId) {
      validationErrors.roleId = "Please select a job role.";
    }

    // Full name
    if (!fullName) {
      validationErrors.fullName = "Please enter your full name.";
    } else if (fullName.length > 120) {
      validationErrors.fullName = "Name cannot exceed 120 characters.";
    }

    // Roll number: ignore leading zeros for numeric roll numbers.
    const canonicalRollNumber = normalizeRollNumber(rollNumber);

    const rollMsg = validateField(
      "rollNumber",
      normalize("rollNumber", canonicalRollNumber),
    );

    if (rollMsg) validationErrors.rollNumber = rollMsg;

    // Graduation year
    if (!graduationYear) {
      validationErrors.graduationYear = "Please select your graduation year.";
    }

    // Work experience
    const experience = String(fd.get("experienceYears") ?? "").trim();
    if (!experience) {
      validationErrors.experienceYears = "Please select your work experience.";
    } else {
      const problem = experienceProblem(
        Number(experience),
        expMin,
        expMax,
        chosen && rolesDiffer ? `the ${chosen.title} role` : "this drive",
      );
      if (problem) validationErrors.experienceYears = problem;
    }

    // Email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    if (!email) {
      validationErrors.email = "Please enter your email address.";
    } else if (!emailRegex.test(email)) {
      validationErrors.email = "Please enter a valid email address.";
    }

    // Mobile: exactly 10 digits, starting with 6, 7, 8 or 9.
    if (!mobile) {
      validationErrors.mobile = "Please enter your mobile number.";
    } else if (!/^[6-9][0-9]{9}$/.test(mobile)) {
      validationErrors.mobile =
        "Mobile number must contain exactly 10 digits and start with 6, 7, 8 or 9.";
    }

    // College
    if (!college) {
      validationErrors.college = "Please select or enter your college.";
    } else if (college.length > 200) {
      validationErrors.college = "College name cannot exceed 200 characters.";
    }

    // Course
    if (!course) {
      validationErrors.course = "Please select or enter your course.";
    }

    // Specialization (required)
    const specMsg = validateField(
      "specialization",
      normalize("specialization", specialization),
    );
    if (specMsg) validationErrors.specialization = specMsg;

    // Custom fields
    for (const f of customFields) {
      const value = String(fd.get(`extra.${f.key}`) ?? "").trim();

      if (f.required && !value) {
        validationErrors[`extra.${f.key}`] = `${f.label} is required.`;
      } else if (value.length > 500) {
        validationErrors[`extra.${f.key}`] =
          `${f.label} cannot exceed 500 characters.`;
      }
    }

    // Consent
    if (fd.get("consent") !== "on") {
      validationErrors.consent =
        "Please accept the privacy notice and assessment terms to continue.";
    }

    return validationErrors;
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (busy) return;

    const fd = new FormData(e.currentTarget);

    // Client-side validation.
    const validationErrors = validateForm(fd);

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      setMessage("Please correct the highlighted fields to continue.");

      focusFirstError(validationErrors);
      return;
    }

    const extra: Record<string, string> = {};

    for (const f of customFields) {
      extra[f.key] = String(fd.get(`extra.${f.key}`) ?? "").trim();
    }

    setBusy(true);
    setMessage(null);
    setErrors({});

    try {
      const res = await fetch("/api/candidate/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          driveCode,
          roleId: fd.get("roleId") ?? "",
          rollNumber: normalizeRollNumber(String(fd.get("rollNumber") ?? "")),
          fullName: String(fd.get("fullName") ?? "").trim(),
          email: String(fd.get("email") ?? "").trim(),
          mobile: String(fd.get("mobile") ?? "").trim(),
          college: String(fd.get("college") ?? "").trim(),
          course: String(fd.get("course") ?? "").trim(),
          specialization: String(fd.get("specialization") ?? "").trim(),
          graduationYear: fd.get("graduationYear"),
          experienceYears: Number(fd.get("experienceYears") ?? 0),
          extra,
          consent: fd.get("consent") === "on",
          ...(editing ? { update: true } : {}),
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        router.push(data.redirect ?? "/assessment");
        return;
      }

      // Backend validation errors.
      const serverErrors: Errors = data.fields ?? {};

      setErrors(serverErrors);
      setMessage(data.error ?? "Registration failed. Please try again.");

      if (Object.keys(serverErrors).length > 0) {
        focusFirstError(serverErrors);
      } else {
        formRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }
    } catch {
      setMessage("Network error. Please check your connection and try again.");

      formRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    } finally {
      setBusy(false);
    }
  }

  let step = 1; // section numbers (the job-role section only exists for multi-role drives)
  const err = (k: string) => errors[k];

  const inv = (k: string) =>
    errors[k]
      ? {
          "aria-invalid": true as const,
          "aria-describedby": `${k}-error`,
        }
      : {};

  return (
    <div className="overflow-hidden rounded-2xl border border-[#e6d9bf] bg-[#fffcf6] shadow-[0_1px_2px_rgba(95,77,49,0.06),0_28px_56px_-32px_rgba(95,77,49,0.45)]">
      <div className="relative bg-ink bg-[radial-gradient(80%_120%_at_100%_0%,rgba(227,205,166,0.18),transparent_70%)] px-6 py-6 text-white">
        <div
          className="bg-gold-gradient absolute inset-x-0 top-0 h-1"
          aria-hidden
        />
        <h2 className="text-xl font-semibold tracking-tight">
          {editing ? "Edit your details" : "Register for this drive"}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-400">
          {editing ? (
            <>Correct anything that is wrong, then save. You can change your details only before you start the test.</>
          ) : (
            <>
              Takes about two minutes. Fields marked{" "}
              <span className="text-brand-300">*</span> are required; one attempt
              per candidate.
            </>
          )}
        </p>
      </div>

      <form ref={formRef} onSubmit={onSubmit} noValidate>
        {message && (
          <div className="border-b border-[#e6d9bf] px-6 py-4">
            <FormAlert>{message}</FormAlert>
          </div>
        )}

        {roles.length > 0 && (
          <FormSection step={step++} title="Job role">
            <Field
              label="Applying for (job role)"
              htmlFor="roleId"
              required
              error={err("roleId")}
            >
              <Select
                id="roleId"
                name="roleId"
                required
                value={roleId}
                onChange={(e) => {
                  setRoleId(e.target.value);
                  clearFieldError("roleId");
                  clearFieldError("experienceYears");
                }}
                {...inv("roleId")}
              >
                <option value="" disabled>
                  Select the role
                </option>

                {roles.map((r) => {
                  const rule = rolesDiffer
                    ? experienceRuleText(r.expMin, r.expMax)
                    : null;
                  return (
                    <option key={r.id} value={r.id}>
                      {r.title}
                      {rule ? ` — ${rule}` : ""}
                    </option>
                  );
                })}
              </Select>
            </Field>
          </FormSection>
        )}

        <FormSection step={step++} title="Personal details">
          <Field
            label="Full name"
            htmlFor="fullName"
            required
            error={err("fullName")}
          >
            <Input
              id="fullName"
              name="fullName"
              defaultValue={initial?.fullName}
              autoComplete="name"
              required
              maxLength={120}
              onChange={() => clearFieldError("fullName")}
              {...inv("fullName")}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email" htmlFor="email" required error={err("email")}>
              <Input
                id="email"
                name="email"
                defaultValue={initial?.email}
                type="email"
                autoComplete="email"
                required
                onChange={() => clearFieldError("email")}
                {...inv("email")}
              />
            </Field>
            <Field
              label="Mobile number"
              htmlFor="mobile"
              required
              error={err("mobile")}
            >
              <Input
                id="mobile"
                name="mobile"
                defaultValue={initial?.mobile}
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                placeholder="9876543210"
                maxLength={10}
                required
                onChange={() => clearFieldError("mobile")}
                {...inv("mobile")}
              />
            </Field>
          </div>
        </FormSection>

        <FormSection step={step++} title="Education">
          <Field
            label="College / University"
            htmlFor="college"
            required
            error={err("college")}
          >
            {colleges.length ? (
              <Select
                id="college"
                name="college"
                required
                defaultValue={initial?.college ?? ""}
                onChange={() => clearFieldError("college")}
                {...inv("college")}
              >
                <option value="" disabled>
                  Select your college
                </option>

                {colleges.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            ) : (
              <Input
                id="college"
                name="college"
                required
                defaultValue={initial?.college}
                maxLength={200}
                onChange={() => clearFieldError("college")}
                {...inv("college")}
              />
            )}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Course"
              htmlFor="course"
              required
              error={err("course")}
            >
              {courses.length ? (
                <Select
                  id="course"
                  name="course"
                  required
                  defaultValue={initial?.course ?? ""}
                  onChange={() => clearFieldError("course")}
                  {...inv("course")}
                >
                  <option value="" disabled>
                    Select course
                  </option>

                  {courses.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </Select>
              ) : (
                <Input
                  id="course"
                  name="course"
                  defaultValue={initial?.course}
                  placeholder="e.g. B.Tech"
                  required
                  onChange={() => clearFieldError("course")}
                  {...inv("course")}
                />
              )}
            </Field>
            <Field
              label="Specialization"
              htmlFor="specialization"
              required
              error={err("specialization")}
            >
              <Input
                id="specialization"
                name="specialization"
                defaultValue={initial?.specialization}
                placeholder="e.g. Computer Science"
                required
                maxLength={80}
                onChange={() => clearFieldError("specialization")}
                {...inv("specialization")}
              />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Roll number"
              htmlFor="rollNumber"
              required
              error={err("rollNumber")}
            >
              <Input
                id="rollNumber"
                name="rollNumber"
                defaultValue={initial?.rollNumber}
                required
                maxLength={50}
                className="uppercase"
                autoComplete="off"
                onChange={handleRollNumberChange}
                {...inv("rollNumber")}
              />
            </Field>
            <Field
              label="Graduation year"
              htmlFor="graduationYear"
              required
              error={err("graduationYear")}
            >
              <Select
                id="graduationYear"
                name="graduationYear"
                required
                defaultValue={initial?.graduationYear ?? ""}
                onChange={() => clearFieldError("graduationYear")}
                {...inv("graduationYear")}
              >
                <option value="" disabled>
                  Select year
                </option>

                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </FormSection>

        <FormSection
          step={step++}
          title={
            customFields.length ? "Experience and other details" : "Experience"
          }
        >
          <Field
            label="Work experience"
            htmlFor="experienceYears"
            required
            hint={
              rolesDiffer && !chosen
                ? "Select your job role first — each role has its own experience rule."
                : expRule
                  ? `${chosen && rolesDiffer ? `${chosen.title} needs` : "This drive needs"}: ${expRule}`
                  : "Choose Fresher if you have not worked full-time yet."
            }
            error={err("experienceYears")}
          >
            <Select
              id="experienceYears"
              name="experienceYears"
              required
              defaultValue={initial?.experienceYears ?? ""}
              onChange={() => clearFieldError("experienceYears")}
              {...inv("experienceYears")}
            >
              <option value="" disabled>
                Select experience
              </option>
              {EXPERIENCE_LEVELS.map((l) => (
                <option key={l} value={experienceYears(l)}>
                  {experienceLabel(l)}
                </option>
              ))}
            </Select>
          </Field>
          {customFields.map((f) => (
            <Field
              key={f.key}
              label={f.label}
              htmlFor={`extra.${f.key}`}
              required={f.required}
              error={err(`extra.${f.key}`)}
            >
              <Input
                id={`extra.${f.key}`}
                name={`extra.${f.key}`}
                defaultValue={initial?.extra?.[f.key]}
                required={f.required}
                maxLength={500}
                onChange={() => clearFieldError(`extra.${f.key}`)}
                {...inv(`extra.${f.key}`)}
              />
            </Field>
          ))}
        </FormSection>

        <div className="space-y-4 px-6 py-6">
          {tabRule && <ProctorNotice text={tabRule} compact />}
          <Checkbox
            name="consent"
            required
            defaultChecked={editing}
            label={
              <>
                I have read the{" "}
                <Link
                  href="/privacy"
                  target="_blank"
                  className="font-medium text-brand-800 underline decoration-brand-600/50 underline-offset-2 hover:text-brand-900"
                >
                  privacy notice
                </Link>{" "}
                and agree that my responses are evaluated (including AI-assisted
                evaluation reviewed by HR) and that the test window is monitored
                for tab switching.
              </>
            }
          />
          {err("consent") && (
            <p className="text-xs text-red-600" role="alert">
              {err("consent")}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {editing ? "Save changes and continue" : "Register and continue"}
          </Button>
          {editing && (
            <Link
              href="/assessment"
              className="block text-center text-sm font-medium text-stone-600 underline-offset-2 hover:text-ink hover:underline"
            >
              Cancel — back to instructions
            </Link>
          )}
        </div>
      </form>
    </div>
  );
}

/** One titled block of the registration form, separated from the next by a line. */
function FormSection({
  step,
  title,
  children,
}: {
  step: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <fieldset className="border-b border-[#e6d9bf] px-6 pb-6 pt-5">
      <legend className="sr-only">{title}</legend>
      <p
        aria-hidden
        className="mb-4 flex items-center gap-3 text-[15px] font-semibold text-ink"
      >
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-xs font-semibold tabular-nums text-brand-300">
          {step}
        </span>
        {title}
      </p>
      <div className="space-y-4">{children}</div>
    </fieldset>
  );
}
