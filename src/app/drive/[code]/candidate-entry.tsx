"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Field, FormAlert, Input, Select } from "@/components/ui/form";
import type { DriveCustomField } from "@/lib/types";

interface Props {
  driveCode: string;
  colleges: string[];
  courses: string[];
  graduationYears: number[];
  customFields: DriveCustomField[];
  tabRule: string | null;
  roles: { id: string; title: string }[];
}

type Errors = Record<string, string>;

export function CandidateEntry({ driveCode, colleges, courses, graduationYears, customFields, tabRule, roles }: Props) {
  const router = useRouter();
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const year = new Date().getFullYear();
  const years = graduationYears.length ? graduationYears : [year - 1, year, year + 1, year + 2];

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const extra: Record<string, string> = {};
    for (const f of customFields) extra[f.key] = String(fd.get(`extra.${f.key}`) ?? "");
    setBusy(true);
    setMessage(null);
    setErrors({});
    try {
      const res = await fetch("/api/candidate/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          driveCode,
          roleId: fd.get("roleId") ?? "",
          rollNumber: fd.get("rollNumber"),
          fullName: fd.get("fullName"),
          email: fd.get("email"),
          mobile: fd.get("mobile"),
          college: fd.get("college"),
          course: fd.get("course"),
          specialization: fd.get("specialization") ?? "",
          graduationYear: fd.get("graduationYear"),
          extra,
          consent: fd.get("consent") === "on",
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) return router.push(data.redirect ?? "/assessment");
      setErrors(data.fields ?? {});
      setMessage(data.error ?? "Registration failed. Please try again.");
    } catch {
      setMessage("Network error. Please check your connection and try again.");
    }
    setBusy(false);
  }

  const err = (k: string) => errors[k];
  const inv = (k: string) => (errors[k] ? { "aria-invalid": true as const, "aria-describedby": `${k}-error` } : {});

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-brand-500/20 bg-ink px-6 py-4">
        <h2 className="font-semibold text-white">Candidate registration</h2>
        <p className="text-xs text-slate-400">Fields marked * are required. Only one attempt is allowed per candidate.</p>
      </div>
      <form onSubmit={onSubmit} noValidate className="space-y-4 p-6">
        {message && <FormAlert>{message}</FormAlert>}

        {roles.length > 0 && (
          <Field label="Applying for (job role)" htmlFor="roleId" required error={err("roleId")}>
            <Select id="roleId" name="roleId" required defaultValue={roles.length === 1 ? roles[0].id : ""} {...inv("roleId")}>
              <option value="" disabled>Select the role</option>
              {roles.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Full name" htmlFor="fullName" required error={err("fullName")}>
          <Input id="fullName" name="fullName" autoComplete="name" required maxLength={120} {...inv("fullName")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Roll number" htmlFor="rollNumber" required error={err("rollNumber")}>
            <Input id="rollNumber" name="rollNumber" required maxLength={50} className="uppercase" {...inv("rollNumber")} />
          </Field>
          <Field label="Graduation year" htmlFor="graduationYear" required error={err("graduationYear")}>
            <Select id="graduationYear" name="graduationYear" required defaultValue="" {...inv("graduationYear")}>
              <option value="" disabled>Select year</option>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </Select>
          </Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Email" htmlFor="email" required error={err("email")}>
            <Input id="email" name="email" type="email" autoComplete="email" required {...inv("email")} />
          </Field>
          <Field label="Mobile number" htmlFor="mobile" required error={err("mobile")}>
            <Input id="mobile" name="mobile" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 98xxxxxxxx" required {...inv("mobile")} />
          </Field>
        </div>
        <Field label="College / University" htmlFor="college" required error={err("college")}>
          {colleges.length ? (
            <Select id="college" name="college" required defaultValue="" {...inv("college")}>
              <option value="" disabled>Select your college</option>
              {colleges.map((c) => <option key={c}>{c}</option>)}
            </Select>
          ) : (
            <Input id="college" name="college" required maxLength={200} {...inv("college")} />
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Course" htmlFor="course" required error={err("course")}>
            {courses.length ? (
              <Select id="course" name="course" required defaultValue="" {...inv("course")}>
                <option value="" disabled>Select course</option>
                {courses.map((c) => <option key={c}>{c}</option>)}
              </Select>
            ) : (
              <Input id="course" name="course" placeholder="e.g. B.Tech" required {...inv("course")} />
            )}
          </Field>
          <Field label="Specialization" htmlFor="specialization">
            <Input id="specialization" name="specialization" placeholder="e.g. Computer Science" />
          </Field>
        </div>
        {customFields.map((f) => (
          <Field key={f.key} label={f.label} htmlFor={`extra.${f.key}`} required={f.required} error={err(`extra.${f.key}`)}>
            <Input id={`extra.${f.key}`} name={`extra.${f.key}`} required={f.required} maxLength={500} {...inv(`extra.${f.key}`)} />
          </Field>
        ))}

        {tabRule && (
          <div className="flex gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>{tabRule}</span>
          </div>
        )}

        <Checkbox
          name="consent"
          required
          label={
            <>
              I have read the{" "}
              <Link href="/privacy" target="_blank" className="font-medium text-brand-700 underline">privacy notice</Link>{" "}
              and agree that my responses are evaluated (including AI-assisted evaluation reviewed by HR) and that the test window is monitored for tab switching.
            </>
          }
        />
        {err("consent") && <p className="text-xs text-red-600">{err("consent")}</p>}

        <Button type="submit" size="lg" className="w-full" disabled={busy}>
          {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Register &amp; continue
        </Button>
      </form>
    </div>
  );
}