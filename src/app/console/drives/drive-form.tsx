"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { FormAlert, Input, Select, Textarea } from "@/components/ui/form";
import { DateTimeInput } from "@/components/ui/datetime-input";
import { SubmitButton } from "@/components/ui/submit-button";
import { LinkButton } from "@/components/ui/button";
import type { ActionState } from "@/lib/action-state";
import type { DriveCustomField } from "@/lib/types";
import { RegistrationFields } from "./registration-fields";
import { RolePicker, type RoleOption } from "./role-picker";
import { ExperienceRangePicker, GraduationYearPicker, RoleExperienceTable } from "./eligibility-pickers";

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
  const [picked, setPicked] = useState<string[]>([]);
  const pickedRoles = (jobRoles ?? []).filter((r) => picked.includes(r.id));
  const usesRoles = pickedRoles.length > 0;

  return (
    <form action={formAction} className="space-y-6 pb-24">
      {state.error && <FormAlert>{state.error}</FormAlert>}

      <Section title="Drive details" description="How the drive appears to students and when they can register.">
        <Row label="Drive name" htmlFor="name" required error={f.name} help="Shown on the drive page and in every e-mail.">
          <Input
            id="name"
            name="name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (!codeTouched.current) setCode(slug(e.target.value));
            }}
            required
            placeholder="e.g. IIT Roorkee — Campus Hiring 2027"
          />
        </Row>
        <Row
          label="Registration link"
          htmlFor="code"
          error={f.code}
          help={isNew ? "Created from the drive name. Share this link with the placement cell." : "Changing it breaks links you have already shared."}
        >
          <div className="flex min-w-0 overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
            <span className="hidden shrink-0 items-center border-r border-slate-200 bg-slate-50 px-3 text-sm text-slate-500 sm:flex">
              {(origin || "").replace(/^https?:\/\//, "")}/drive/
            </span>
            <input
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
              placeholder="iit-roorkee-2027"
              className="h-10 min-w-0 flex-1 border-0 bg-transparent px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
          </div>
        </Row>
        <Row label="Status" htmlFor="status" required error={f.status} help="Students can register only while the drive is Open.">
          <Select id="status" name="status" defaultValue={values?.status ?? "DRAFT"} className="max-w-md">
            <option value="DRAFT">Draft — not visible to students</option>
            <option value="OPEN">Open — accepting registrations</option>
            <option value="CLOSED">Closed — no new registrations</option>
            <option value="ARCHIVED">Archived — hidden from everyone</option>
          </Select>
        </Row>
        <Row label="About this drive" htmlFor="description" error={f.description} help="Optional. Two or three lines shown on the drive page.">
          <Textarea
            id="description"
            name="description"
            defaultValue={values?.description}
            rows={3}
            placeholder="e.g. On-campus hiring for the 2027 batch. Selected candidates join our Gurugram office in July 2027."
          />
        </Row>
        <Row label="Registration window" htmlFor="startsAt" error={f.startsAt ?? f.endsAt} help="Leave the start empty to open now, and the end empty for no closing date.">
          <div className="grid max-w-xl gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-slate-500">
              Opens
              <span className="mt-1 block">
                <DateTimeInput id="startsAt" name="startsAt" defaultValue={values?.startsAt} />
              </span>
            </label>
            <label className="text-xs font-medium text-slate-500">
              Closes
              <span className="mt-1 block">
                <DateTimeInput id="endsAt" name="endsAt" defaultValue={values?.endsAt} />
              </span>
            </label>
          </div>
        </Row>
        {!jobRoles && (
          <Row
            label="Common test"
            htmlFor="assessmentId"
            error={f.assessmentId}
            help={locked ? "Locked: students have already registered." : "Used only when the drive has no job roles. Job roles are managed below."}
          >
            <Select id="assessmentId" name="assessmentId" defaultValue={values?.assessmentId ?? ""} disabled={locked} className="max-w-xl">
              <option value="">No common test — use job roles</option>
              {assessments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title} (v{a.version}, {a.status.toLowerCase()})
                </option>
              ))}
            </Select>
            {locked && <input type="hidden" name="assessmentId" value={values?.assessmentId ?? ""} />}
          </Row>
        )}
      </Section>

      {jobRoles && (
        <Section
          title="Job roles and tests"
          description="Tick every role you are hiring for. Students pick one role when they register and take only that role's test."
          flush
        >
          <RolePicker roles={jobRoles} picked={picked} onChange={setPicked} />
          {!usesRoles && (
            <div className="border-t border-slate-200">
              <Row
                label="Or one test for everyone"
                htmlFor="assessmentId"
                error={f.assessmentId}
                help="Only when you are not using job roles. Every student takes this test."
              >
                <Select id="assessmentId" name="assessmentId" defaultValue={values?.assessmentId ?? ""} className="max-w-xl">
                  <option value="">Select a published test</option>
                  {assessments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title} (v{a.version}, {a.status.toLowerCase()})
                    </option>
                  ))}
                </Select>
              </Row>
            </div>
          )}
        </Section>
      )}

      <Section title="Who can apply" description="Leave any rule empty to allow everyone. Students who do not match are stopped at registration with a clear message.">
        <Row label="Colleges" htmlFor="colleges" help="One per line. Students pick from this list.">
          <Textarea id="colleges" name="colleges" rows={4} defaultValue={values?.colleges.join("\n")} placeholder={"e.g. IIT Roorkee\nQuantum University"} />
        </Row>
        <Row label="Courses" htmlFor="eligibleCourses" help="One per line. Students pick from this list.">
          <Textarea id="eligibleCourses" name="eligibleCourses" rows={4} defaultValue={values?.eligibleCourses.join("\n")} placeholder={"e.g. B.Tech\nMCA"} />
        </Row>
        <Row label="Passing-out years" htmlFor="gy-mode" error={f.graduationYears}>
          <GraduationYearPicker initial={values?.graduationYears ?? []} />
        </Row>
        {usesRoles ? (
          <Row label="Work experience" help="Set per job role. Students see the rule of the role they pick, and are checked against it.">
            <RoleExperienceTable roles={pickedRoles} />
          </Row>
        ) : (
          <Row
            label="Work experience"
            htmlFor="minExperienceYears"
            help={jobRoles ? "Applies to everyone. Tick job roles above to set it per role." : "Default for job roles without their own rule. Set a role's own rule under Job roles below."}
          >
            <ExperienceRangePicker
              initialMin={values?.minExperienceYears ?? null}
              initialMax={values?.maxExperienceYears ?? null}
              error={f.maxExperienceYears ?? f.minExperienceYears}
            />
          </Row>
        )}
      </Section>

      <Section title="Test security" description="What happens when a student switches tab, minimises the browser or leaves the test window. Students see this rule before they start.">
        <div className="px-6 py-5">
          <div className="grid overflow-hidden rounded-lg border border-slate-200 sm:grid-cols-2 lg:grid-cols-4" role="radiogroup" aria-label="Tab switching rule">
            {TAB_OPTIONS.map((o, i) => (
              <label
                key={o.value}
                className={`relative flex cursor-pointer gap-3 p-4 text-sm transition-colors ${i > 0 ? "border-t border-slate-200 sm:border-t-0 sm:border-l" : ""} ${i === 2 ? "sm:border-l-0 sm:border-t lg:border-l lg:border-t-0" : ""} ${i === 3 ? "sm:border-t lg:border-t-0" : ""} ${tabPolicy === o.value ? "bg-brand-50" : "hover:bg-slate-50"}`}
              >
                {tabPolicy === o.value && <span aria-hidden className="absolute inset-x-0 top-0 h-0.5 bg-brand-600" />}
                <input
                  type="radio"
                  name="tabSwitchPolicy"
                  value={o.value}
                  checked={tabPolicy === o.value}
                  onChange={() => setTabPolicy(o.value)}
                  className="mt-0.5 h-4 w-4 accent-brand-700"
                />
                <span>
                  <span className="block font-semibold text-slate-900">{o.title}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-slate-500">{o.value === "DEFAULT" && defaultTabRule ? defaultTabRule : o.text}</span>
                </span>
              </label>
            ))}
          </div>
          {tabPolicy === "WARN" && (
            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
              <label htmlFor="tabSwitchWarnings" className="font-medium text-slate-700">Warnings before auto-submit</label>
              <Input id="tabSwitchWarnings" name="tabSwitchWarnings" type="number" min={1} max={5} defaultValue={values?.tabSwitchWarnings ?? 1} className="w-20" />
              <span className="text-xs text-slate-500">1 = one warning, then the next switch submits the test.</span>
              {f.tabSwitchWarnings && <span className="text-xs text-red-600">{f.tabSwitchWarnings}</span>}
            </div>
          )}
        </div>
      </Section>

      <Section title="Additional registration fields" description="Optional. Ask for details beyond the standard form, such as CGPA or active backlogs. Mark a field Required if students must fill it.">
        <div className="px-6 py-5">
          <RegistrationFields initial={values?.customFields ?? []} error={f.customFields} />
        </div>
      </Section>

      {/* Action bar stays at the bottom of the screen while the form scrolls */}
      <div className="sticky bottom-0 z-20 -mx-4 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            {usesRoles
              ? `${pickedRoles.length} job role${pickedRoles.length === 1 ? "" : "s"} · tests are created or reused when you save`
              : "Fields marked * are required."}
          </p>
          <div className="flex gap-2">
            <LinkButton href="/console/drives" variant="outline">
              Cancel
            </LinkButton>
            <SubmitButton pendingText="Saving…">{isNew ? "Create drive" : "Save changes"}</SubmitButton>
          </div>
        </div>
      </div>
    </form>
  );
}

/** A form section: title row, then rows divided by lines. `flush` lets the content run edge to edge (tables). */
function Section({ title, description, flush, children }: { title: string; description?: string; flush?: boolean; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
      <header className={`px-6 py-4 ${flush ? "" : "border-b border-slate-200"}`}>
        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
        {description && <p className="mt-0.5 max-w-3xl text-sm text-slate-500">{description}</p>}
      </header>
      <div className={flush ? "" : "divide-y divide-slate-100"}>{children}</div>
    </section>
  );
}

/** One labelled row: label and help on the left, the control on the right (stacked on phones). */
function Row({
  label,
  htmlFor,
  required,
  help,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  help?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-2 px-6 py-5 md:grid-cols-[15rem_minmax(0,1fr)] md:gap-8">
      <div>
        <label htmlFor={htmlFor} className="text-sm font-medium text-slate-900">
          {label}
          {required && <span className="ml-0.5 text-red-600" aria-hidden>*</span>}
        </label>
        {help && <p className="mt-1 text-xs leading-relaxed text-slate-500">{help}</p>}
      </div>
      <div className="min-w-0">
        {children}
        {error && (
          <p className="mt-1.5 text-xs text-red-600" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
