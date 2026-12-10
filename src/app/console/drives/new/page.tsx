import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { PageHeader } from "@/components/ui/card";
import { DriveForm } from "../drive-form";
import { saveDrive, saveDriveFromRequest } from "../actions";
import { getSettings } from "@/lib/settings";
import { describeDefaultRule } from "@/lib/proctoring";
import { bankPools } from "@/lib/role-setup";
import { countsFromSnapshot } from "@/lib/role-test-counts";

export const metadata = { title: "New drive" };

export default async function NewDrivePage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}) {
  await requireStaff("drives.manage");
  // "Create drive" from a college's campus request: fill the form with its details.
  const { from } = await searchParams;
  const req = from
    ? await prisma.campusRequest.findUnique({ where: { id: from } })
    : null;
  const prefill = req
    ? {
        name: `${req.collegeName} Campus Drive ${req.graduationYears.split(",")[0]?.trim() ?? ""}`.trim(),
        description: `Campus drive for ${req.collegeName}, ${req.city}. Coordinator: ${req.coordinatorName} (${req.designation}), ${req.email}, ${req.phone}.`,
        colleges: [req.collegeName],
        eligibleCourses: req.courses
          .split(/,(?![^(]*\))|\n/)
          .map((c) => c.trim())
          .filter(Boolean),
        graduationYears: (req.graduationYears.match(/\d{4}/g) ?? []).map(
          Number,
        ),
      }
    : undefined;
  const [assessments, roles] = await Promise.all([
    prisma.assessment.findMany({
      where: { status: { not: "ARCHIVED" } },
      select: { id: true, title: true, status: true, version: true },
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
  const pools = await bankPools(roles.map((r) => r.id));
  const defaultTabRule = describeDefaultRule(await getSettings());
  return (
    <>
      <PageHeader
        title="New recruitment drive"
        breadcrumb={<Link href="/console/drives">Recruitment drives</Link>}
      />
      <DriveForm
        action={
          req
            ? saveDriveFromRequest.bind(null, req.id)
            : saveDrive.bind(null, null)
        }
        prefill={prefill}
        defaultTabRule={defaultTabRule}
        assessments={assessments}
        jobRoles={roles.map((r) => {
          const live = r.assessments[0];
          const snap = (live?.publishedSnapshot ?? null) as {
            totalQuestions?: number;
          } | null;
          return {
            id: r.id,
            name: r.name,
            approved: r._count.questions,
            liveTest: live ? `${live.title} (v${live.version})` : null,
            liveQuestions: snap?.totalQuestions ?? null,
            liveCounts: live
              ? countsFromSnapshot(live.publishedSnapshot)
              : null,
            pools: pools[r.id],
          };
        })}
      />
    </>
  );
}
