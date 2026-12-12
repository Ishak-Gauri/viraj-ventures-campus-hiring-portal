import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { PageHeader } from "@/components/ui/card";
import { DriveForm } from "../drive-form";
import { saveDrive, saveDriveFromRequest } from "../actions";
import { getSettings } from "@/lib/settings";
import { describeDefaultRule } from "@/lib/proctoring";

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
  // Job roles are searched from the server inside the form (fast with 10,000+ role banks).
  const assessments = await prisma.assessment.findMany({
    where: { status: { in: ["PUBLISHED", "ACTIVE"] } },
    select: { id: true, title: true, status: true, version: true },
    orderBy: { title: "asc" },
    take: 500,
  });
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
        rolePicker
      />
    </>
  );
}
