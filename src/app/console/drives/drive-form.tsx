"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Field, FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { DateTimeInput } from "@/components/ui/datetime-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { LinkButton } from "@/components/ui/button";
import type { ActionState } from "@/lib/action-state";
import type { DriveCustomField } from "@/lib/types";
import { RegistrationFields } from "./registration-fields";
import { RolePicker, type RoleOption } from "./role-picker";
import { ExperienceRangePicker, GraduationYearPicker } from "./eligibility-pickers";

export interface DriveFormValues {
  name: string;
  code: string;
  description: string;
  status: string;
  assessmentId: string | null;
  colleges: string[];
  eligibleCourses: string[];
  graduationYears: number[];
  minExperienceYears?: number | null;
  maxExperienceYears?: number | null;
  startsAt: string | null;
  endsAt: string | null;
  customFields: DriveCustomField[];
  tabSwitchPolicy?: string | null;
  tabSwitchWarnings?: number | null;
}

const TAB_OPTIONS = [
  { value: "DEFAULT", title: "Use the default", text: "Follow Settings → Test security." },
  { value: "SUBMIT", title: "Strict", text: "Submit the test on the first tab switch." },
  { value: "WARN", title: "Warn first", text: "Show a warning; submit when the warnings run out." },
  { value: "OFF", title: "Off", text: "Do not watch tab switching for this drive." },
] as const;

export function DriveForm({
  action,
  values: savedValues,
  prefill,
  assessments,
  locked,
  jobRoles,
  defaultTabRule,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  values?: DriveFormValues;
  /** New drive only: start the form with these values (e.g. from a college's campus request). */
  prefill?: Partial<DriveFormValues>;
  assessments: { id: string; title: string; status: string; version: number }[];
  locked?: boolean;
  /** Only on the New drive page: pick job roles right away. */
  jobRoles?: RoleOption[];
  /** The Settings rule in words, shown next to "Use the default". */
  defaultTabRule?: string;
}) {
  const [state, formAction] = useActionState(action, {});
  const f = state.fields ?? {};
  const isNew = !savedValues;
  const values: DriveFormValues | undefined =
    savedValues ??
    (prefill
      ? {
          name: "",
          code: "",
          description: "",
          status: "DRAFT",
          assessmentId: null,
          colleges: [],
          eligibleCourses: [],
          graduationYears: [],
          startsAt: null,
          endsAt: null,
          customFields: [],
          ...prefill,
        }
      : undefined);
  const [name, setName] = useState(values?.name ?? "");
  const [code, setCode] = useState(values?.code ?? "");
  const codeTouched = useRef(!isNew);
  const [origin, setOrigin] = useState("");
  const [tabPolicy, setTabPolicy] = useState<string>(values?.tabSwitchPolicy ?? "DEFAULT");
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
                : jobRoles
                  ? "One test for everyone. Hiring for several job roles? Leave this empty and pick the roles below."
                  : "One test for everyone. For several job roles, leave this empty and use the Job roles section above."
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

      {jobRoles && (
        <Card>
          <CardHeader
            title="Job roles in this drive"
            description="One drive can hire for many roles (e.g. Full-stack, QA, Sales, HR). Students choose their role when registering and get only that role's test. Leave empty if everyone takes the same test."
          />
          <CardBody>
            <RolePicker roles={jobRoles} />
          </CardBody>
        </Card>
      )}

      <Card>
        <CardHeader
          title="Tab switching during the test"
          description="What happens if a student switches tab, minimises the browser or leaves the test window. Students see this rule before they start."
        />
        <CardBody className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="radiogroup" aria-label="Tab switching rule">
            {TAB_OPTIONS.map((o) => (
              <label
                key={o.value}
                className={`flex cursor-pointer gap-3 rounded-lg border p-3 text-sm transition ${tabPolicy === o.value ? "border-brand-500 bg-brand-50 ring-1 ring-brand-500" : "border-slate-200 hover:border-slate-300"}`}
              >
                <input
                  type="radio"
                  name="tabSwitchPolicy"
                  value={o.value}
                  checked={tabPolicy === o.value}
                  onChange={() => setTabPolicy(o.value)}
                  className="mt-0.5 h-4 w-4 accent-brand-600"
                />
                <span>
                  <span className="block font-semibold text-slate-900">{o.title}</span>
                  <span className="block text-xs text-slate-500">{o.value === "DEFAULT" && defaultTabRule ? defaultTabRule : o.text}</span>
                </span>
              </label>
            ))}
          </div>
          {tabPolicy === "WARN" && (
            <Field label="Warnings before the test is submitted" htmlFor="tabSwitchWarnings" error={f.tabSwitchWarnings} hint="1 = one warning, then the next switch submits the test." className="max-w-xs">
              <Input id="tabSwitchWarnings" name="tabSwitchWarnings" type="number" min={1} max={5} defaultValue={values?.tabSwitchWarnings ?? 1} />
            </Field>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Who can apply" description="Leave a box empty to allow everyone." />
        <CardBody className="space-y-6">
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Colleges" htmlFor="colleges" hint="One college per line">
              <Textarea id="colleges" name="colleges" rows={5} defaultValue={values?.colleges.join("\n")} />
            </Field>
            <Field label="Courses" htmlFor="eligibleCourses" hint="One course per line, e.g. B.Tech">
              <Textarea id="eligibleCourses" name="eligibleCourses" rows={5} defaultValue={values?.eligibleCourses.join("\n")} />
            </Field>
          </div>
          <div className="grid gap-5 md:grid-cols-2">
            <GraduationYearPicker initial={values?.graduationYears ?? []} error={f.graduationYears} />
            <ExperienceRangePicker
              initialMin={values?.minExperienceYears ?? null}
              initialMax={values?.maxExperienceYears ?? null}
              error={f.maxExperienceYears ?? f.minExperienceYears}
            />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Extra questions on the registration form"
          description="Optional. Ask students for anything more than the normal details — e.g. CGPA or backlogs. Tick “Must fill” if it is required."
        />
        <CardBody>
          <RegistrationFields initial={values?.customFields ?? []} error={f.customFields} />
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
