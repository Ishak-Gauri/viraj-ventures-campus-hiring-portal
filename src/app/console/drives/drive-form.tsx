"use client";

import { useActionState } from "react";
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
  return (
    <form action={formAction} className="space-y-6">
      {state.error && <FormAlert>{state.error}</FormAlert>}
      <Card>
        <CardHeader title="Drive details" />
        <CardBody className="grid gap-5 md:grid-cols-2">
          <Field label="Drive name" htmlFor="name" required error={f.name} className="md:col-span-2">
            <Input id="name" name="name" defaultValue={values?.name} required placeholder="IIT Roorkee — Software Engineer 2027" />
          </Field>
          <Field label="Public URL code" htmlFor="code" required error={f.code} hint="Candidates open /drive/<code>">
            <Input id="code" name="code" defaultValue={values?.code} required pattern="[a-z0-9][a-z0-9-]{2,60}" placeholder="iitr-se-2027" />
          </Field>
          <Field label="Status" htmlFor="status" required error={f.status} hint="Only OPEN drives accept registrations">
            <Select id="status" name="status" defaultValue={values?.status ?? "DRAFT"}>
              <option value="DRAFT">Draft</option>
              <option value="OPEN">Open</option>
              <option value="CLOSED">Closed</option>
              <option value="ARCHIVED">Archived</option>
            </Select>
          </Field>
          <Field label="Description" htmlFor="description" error={f.description} className="md:col-span-2">
            <Textarea id="description" name="description" defaultValue={values?.description} rows={3} />
          </Field>
          <Field label="Assessment" htmlFor="assessmentId" error={f.assessmentId} hint={locked ? "Locked: candidates have registered" : "Must be published to open the drive"}>
            <Select id="assessmentId" name="assessmentId" defaultValue={values?.assessmentId ?? ""} disabled={locked}>
              <option value="">— None —</option>
              {assessments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} (v{a.version}, {a.status.toLowerCase()})
                </option>
              ))}
            </Select>
            {locked && <input type="hidden" name="assessmentId" value={values?.assessmentId ?? ""} />}
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Window opens" htmlFor="startsAt" error={f.startsAt}>
              <DateTimeInput id="startsAt" name="startsAt" defaultValue={values?.startsAt} />
            </Field>
            <Field label="Window closes" htmlFor="endsAt" error={f.endsAt}>
              <DateTimeInput id="endsAt" name="endsAt" defaultValue={values?.endsAt} />
            </Field>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Eligibility" description="Leave a list empty to allow any value." />
        <CardBody className="grid gap-5 md:grid-cols-3">
          <Field label="Colleges" htmlFor="colleges" hint="One per line">
            <Textarea id="colleges" name="colleges" rows={5} defaultValue={values?.colleges.join("\n")} />
          </Field>
          <Field label="Eligible courses" htmlFor="eligibleCourses" hint="One per line, e.g. B.Tech">
            <Textarea id="eligibleCourses" name="eligibleCourses" rows={5} defaultValue={values?.eligibleCourses.join("\n")} />
          </Field>
          <Field label="Graduation years" htmlFor="graduationYears" hint="Comma separated, e.g. 2026, 2027" error={f.graduationYears}>
            <Textarea id="graduationYears" name="graduationYears" rows={5} defaultValue={values?.graduationYears.join(", ")} />
          </Field>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Additional registration fields" description='One per line as "key: Label" — add * for required. Example: cgpa: CGPA*' />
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
