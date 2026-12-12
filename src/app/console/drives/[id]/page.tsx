import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, Copy, FileSearch, XCircle } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { CopyLink } from "@/components/copy-link";
import type { DriveCustomField } from "@/lib/types";
import { DriveForm } from "../drive-form";
import {
  addRole,
  addRolesFromBanks,
  deleteRole,
  duplicateDrive,
  saveDrive,
  updateRoleExperience,
} from "../actions";
import { RoleExperienceForm } from "./role-experience-form";
import { experienceRuleText } from "@/lib/eligibility";
import { RoleForm } from "./role-form";
import { BankRolesForm } from "./bank-roles-form";
import { RoleTestEditor } from "./role-test-editor";
import { StatusBadge } from "@/components/ui/badge";
import { ConfirmSubmitButton } from "@/components/ui/submit-button";
import { driveLive, assessmentLive } from "@/lib/drive-live";
import { Trash2 } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { describeDefaultRule } from "@/lib/proctoring";
import { bankPools } from "@/lib/role-setup";
import { countsFromSnapshot } from "@/lib/role-test-counts";

export const metadata = { title: "Edit drive" };

export default async function EditDrivePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ notice?: string }>;
}) {
  await requireStaff("drives.manage");
  const { id } = await params;
  const { notice } = await searchParams;
  const [drive, assessments, jobRoles] = await Promise.all([
    prisma.drive.findUnique({
      where: { id },
      include: {
        assessment: { select: { status: true } },
        roles: {
          orderBy: { order: "asc" },
          include: {
            assessment: {
              select: {
                title: true,
                status: true,
                version: true,
                publishedSnapshot: true,
              },
            },
            _count: { select: { candidates: true } },
          },
        },
        _count: { select: { candidates: true } },
      },
    }),
    prisma.assessment.findMany({
      where: { status: { not: "ARCHIVED" } },
      select: {
        id: true,
        title: true,
        status: true,
        version: true,
        jobRole: { select: { name: true } },
      },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.jobRole.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        _count: { select: { questions: { where: { status: "APPROVED" } } } },
        assessments: {
          where: { status: { in: ["PUBLISHED", "ACTIVE"] } },
          orderBy: { publishedAt: "desc" },
          take: 1,
          select: { title: true, version: true, publishedSnapshot: true },
        },
      },
    }),
  ]);
  if (!drive) notFound();
  // How many usable questions every role's bank has for each part of a test (the most the admin can ask for).
  const pools = await bankPools(jobRoles.map((r) => r.id));

  const now = new Date();
  const hasRoles = drive.roles.length > 0;
  const checks = [
    hasRoles
      ? {
          ok: drive.roles.some((r) => assessmentLive(r.assessment)),
          label: "At least one role has a published assessment",
        }
      : {
          ok: assessmentLive(drive.assessment),
          label: "A published assessment is attached",
        },
    { ok: drive.status === "OPEN", label: "Drive status is Open" },
    {
      ok: !drive.endsAt || drive.endsAt > now,
      label: "Closing time has not passed",
    },
  ];
  const live = driveLive(drive) && checks.every((c) => c.ok);

  const defaultTabRule = describeDefaultRule(await getSettings());
  return (
    <>
      <PageHeader
        title={drive.name}
        breadcrumb={
          <Link href="/console/drives" className="hover:text-slate-700">
            Recruitment drives
          </Link>
        }
        description={`${drive._count.candidates} registered candidate(s)`}
        actions={
          <>
            <LinkButton href={`/console/reports/${drive.id}`} variant="outline">
              <FileSearch className="h-4 w-4" /> Drive report
            </LinkButton>
            <form action={duplicateDrive.bind(null, drive.id)}>
              <SubmitButton variant="outline">
                <Copy className="h-4 w-4" /> Duplicate
              </SubmitButton>
            </form>
          </>
        }
      />
      {notice && (
        <div
          role="alert"
          className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          {notice}
        </div>
      )}

      <Card className="mb-6 overflow-hidden">
        <CardHeader
          title="Candidate registration link"
          description="Send this link to students (email, WhatsApp or the placement cell). They register, read the instructions and take the test from it."
          actions={
            live ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />{" "}
                Live
              </span>
            ) : (
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                Not live yet
              </span>
            )
          }
        />
        <CardBody className="space-y-4">
          <CopyLink path={`/drive/${drive.code}`} />
          <ul className="grid gap-2 text-sm sm:grid-cols-3">
            {checks.map((c) => (
              <li
                key={c.label}
                className={
                  c.ok
                    ? "flex items-center gap-2 text-emerald-700"
                    : "flex items-center gap-2 text-amber-700"
                }
              >
                {c.ok ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}{" "}
                {c.label}
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <Card className="mb-6">
        <CardHeader
          title={`Job roles in this drive (${drive.roles.length})`}
          description="One drive can hire for many roles. Each role has its own test; candidates pick their role while registering and get only that role's questions."
        />
        <CardBody className="space-y-5">
          <div className="rounded-lg border border-brand-200 bg-brand-50/40 p-4">
            <p className="mb-3 text-sm font-semibold text-slate-900">
              Quick add from role banks
            </p>
            <BankRolesForm
              action={addRolesFromBanks.bind(null, drive.id)}
              roles={jobRoles.map((r) => {
                const liveTest = r.assessments[0];
                const snap = (liveTest?.publishedSnapshot ?? null) as {
                  totalQuestions?: number;
                } | null;
                return {
                  id: r.id,
                  name: r.name,
                  approved: r._count.questions,
                  liveTest: liveTest
                    ? `${liveTest.title} (v${liveTest.version})`
                    : null,
                  inDrive: drive.roles.some(
                    (dr) =>
                      dr.title.trim().toLowerCase() === r.name.toLowerCase(),
                  ),
                  pools: pools[r.id],
                  liveQuestions: snap?.totalQuestions ?? null,
                  liveCounts: liveTest
                    ? countsFromSnapshot(liveTest.publishedSnapshot)
                    : null,
                };
              })}
            />
          </div>
          {drive.roles.length > 0 && (
            <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {drive.roles.map((r) => {
                const snap = (r.assessment.publishedSnapshot ?? null) as {
                  totalQuestions?: number;
                } | null;
                return (
                  <li key={r.id} className="px-4 py-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-medium text-slate-900">{r.title}</p>
                        <p className="text-xs text-slate-500">
                          {r.assessment.title} (v{r.assessment.version})
                          {snap?.totalQuestions
                            ? ` · ${snap.totalQuestions} questions per candidate`
                            : ""}{" "}
                          · {r._count.candidates} candidate(s)
                          {r.description ? ` · ${r.description}` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusBadge status={r.assessment.status} />
                        <Link
                          href={`/console/candidates?drive=${drive.id}&role=${encodeURIComponent(r.title)}`}
                          className="text-xs font-medium text-brand-700 hover:underline"
                        >
                          Candidates
                        </Link>
                        {r._count.candidates === 0 && (
                          <form action={deleteRole.bind(null, drive.id, r.id)}>
                            <ConfirmSubmitButton
                              variant="ghost"
                              size="icon"
                              aria-label="Remove role"
                              message={`Remove role "${r.title}"?`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </ConfirmSubmitButton>
                          </form>
                        )}
                      </div>
                    </div>
                    {/* Who can apply for this role: its own work-experience rule */}
                    <RoleExperienceForm
                      action={updateRoleExperience.bind(null, drive.id, r.id)}
                      initialMin={r.minExperienceYears}
                      initialMax={r.maxExperienceYears}
                      driveRule={experienceRuleText(drive.minExperienceYears, drive.maxExperienceYears)}
                    />
                    {/* Edit: change the total and how many questions come from each part */}
                    <RoleTestEditor driveId={drive.id} roleId={r.id} />
                  </li>
                );
              })}
            </ul>
          )}
          <details className="rounded-lg border border-slate-200 p-4">
            <summary className="cursor-pointer text-sm font-semibold text-slate-800">
              Add a custom role (own name + any published assessment)
            </summary>
            <div className="mt-4">
              <RoleForm
                action={addRole.bind(null, drive.id)}
                assessments={assessments}
              />
            </div>
          </details>
        </CardBody>
      </Card>

      <DriveForm
        defaultTabRule={defaultTabRule}
        action={saveDrive.bind(null, drive.id)}
        assessments={assessments}
        locked={drive._count.candidates > 0}
        values={{
          name: drive.name,
          code: drive.code,
          description: drive.description ?? "",
          status: drive.status,
          assessmentId: drive.assessmentId,
          colleges: drive.colleges,
          eligibleCourses: drive.eligibleCourses,
          graduationYears: drive.graduationYears,
          minExperienceYears: drive.minExperienceYears,
          maxExperienceYears: drive.maxExperienceYears,
          startsAt: drive.startsAt?.toISOString() ?? null,
          endsAt: drive.endsAt?.toISOString() ?? null,
          customFields:
            (drive.customFields as unknown as DriveCustomField[] | null) ?? [],
          tabSwitchPolicy: drive.tabSwitchPolicy,
          tabSwitchWarnings: drive.tabSwitchWarnings,
        }}
      />
    </>
  );
}
