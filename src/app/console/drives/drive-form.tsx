"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { DateTimeInput } from "@/components/ui/datetime-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { LinkButton } from "@/components/ui/button";
import type { ActionState } from "@/lib/action-state";
import type { DriveCustomField } from "@/lib/types";

export interface DriveFormValues {
  name: string;
  code: string;
  description: string;
  status: string;
  assessmentId: string | null;
  colleges: string[];
  eligibleCourses: string[];
  graduationYears: number[];
  startsAt: string | null;
  endsAt: string | null;
  customFields: DriveCustomField[];
}

export function DriveForm({
  action,
  values,
  assessments,
  locked,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  values?: DriveFormValues;
  assessments: { id: string; title: string; status: string; version: number }[];
  locked?: boolean;
}) {
  const [state, formAction] = useActionState(action, {});
  const f = state.fields ?? {};
  const isNew = !values;
  const [name, setName] = useState(values?.name ?? "");
  const [code, setCode] = useState(values?.code ?? "");
  const codeTouched = useRef(!isNew);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const slug = (s: string) =>
    s
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50)
      .replace(/-+$/g, "");
  return (
    <form action={formAction} className="space-y-6">
      {state.error && <FormAlert>{state.error}</FormAlert>}
      <Card>
        <CardHeader title="Drive details" />
        <CardBody className="grid gap-5 md:grid-cols-2">
          <Field label="Drive name" htmlFor="name" required error={f.name} className="md:col-span-2" hint="Example: IIT Roorkee — Software Engineer 2027">
            <Input
              id="name"
              name="name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!codeTouched.current) setCode(slug(e.target.value));
              }}
              required
              placeholder="IIT Roorkee — Software Engineer 2027"
            />
          </Field>
          <Field
            label="Drive link"
            htmlFor="code"
            error={f.code}
            hint={
              isNew
                ? "Made automatically from the drive name. You can change it. Students use this link to register."
                : "Students use this link to register. Changing it will break links you already shared."
            }
          >
            <Input
              id="code"
              name="code"
              value={code}
              onChange={(e) => {
                const v = e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-");
                codeTouched.current = v !== ""; // cleared → follow the drive name again
                setCode(v || slug(name));
              }}
              pattern="[a-z0-9][a-z0-9\-]{2,60}"
              title="Only small letters, numbers and dashes (-), at least 3 characters"
              placeholder="iit-roorkee-software-engineer-2027"
            />
            <p className="mt-1 break-all text-xs text-slate-500">
              Link: <span className="font-medium text-slate-700">{origin || ""}/drive/{code || slug(name) || "…"}</span>
            </p>
          </Field>
          <Field label="Status" htmlFor="status" required error={f.status} hint="Students can register only when the drive is Open.">
            <Select id="status" name="status" defaultValue={values?.status ?? "DRAFT"}>
              <option value="DRAFT">Draft — not visible to students yet</option>
              <option value="OPEN">Open — students can register</option>
              <option value="CLOSED">Closed — no new registrations</option>
              <option value="ARCHIVED">Archived — hidden</option>
            </Select>
          </Field>
          <Field label="About this drive" htmlFor="description" error={f.description} className="md:col-span-2" hint="Short text shown to students on the drive page (optional).">
            <Textarea id="description" name="description" defaultValue={values?.description} rows={3} />
          </Field>
          <Field
            label="Test for this drive"
            htmlFor="assessmentId"
            error={f.assessmentId}
            hint={
              locked
                ? "Cannot be changed: students have already registered."
                : "Pick a published test. Hiring for several job roles? Leave this empty and add the roles after saving."
            }
          >
            <Select id="assessmentId" name="assessmentId" defaultValue={values?.assessmentId ?? ""} disabled={locked}>
              <option value="">— No common test (use job roles) —</option>
              {assessments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} (v{a.version}, {a.status.toLowerCase()})
                </option>
              ))}
            </Select>
            {locked && <input type="hidden" name="assessmentId" value={values?.assessmentId ?? ""} />}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Registration starts" htmlFor="startsAt" error={f.startsAt} hint="Leave empty to start now">
              <DateTimeInput id="startsAt" name="startsAt" defaultValue={values?.startsAt} />
            </Field>
            <Field label="Registration ends" htmlFor="endsAt" error={f.endsAt} hint="Leave empty for no end date">
              <DateTimeInput id="endsAt" name="endsAt" defaultValue={values?.endsAt} />
            </Field>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Who can apply" description="Leave a box empty to allow everyone." />
        <CardBody className="grid gap-5 md:grid-cols-3">
          <Field label="Colleges" htmlFor="colleges" hint="One college per line">
            <Textarea id="colleges" name="colleges" rows={5} defaultValue={values?.colleges.join("\n")} />
          </Field>
          <Field label="Courses" htmlFor="eligibleCourses" hint="One course per line, e.g. B.Tech">
            <Textarea id="eligibleCourses" name="eligibleCourses" rows={5} defaultValue={values?.eligibleCourses.join("\n")} />
          </Field>
          <Field label="Passing-out years" htmlFor="graduationYears" hint="Example: 2026, 2027" error={f.graduationYears}>
            <Textarea id="graduationYears" name="graduationYears" rows={5} defaultValue={values?.graduationYears.join(", ")} />
          </Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Extra questions on the registration form"
          description='Optional. Write one per line like "cgpa: CGPA". Put * at the end if students must fill it, e.g. "cgpa: CGPA*".'
        />
        <CardBody>
          <Textarea
            name="customFields"
            rows={4}
            aria-label="Additional registration fields"
            defaultValue={values?.customFields.map((c) => `${c.key}: ${c.label}${c.required ? "*" : ""}`).join("\n")}
          />
          {f.customFields && <p className="mt-1 text-xs text-red-600">{f.customFields}</p>}
        </CardBody>
      </Card>

      <div className="flex justify-end gap-2">
        <LinkButton href="/console/drives" variant="outline">
          Cancel
        </LinkButton>
        <SubmitButton pendingText="Saving…">Save drive</SubmitButton>
      </div>
    </form>
  );
}
