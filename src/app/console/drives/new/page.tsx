import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { PageHeader } from "@/components/ui/card";
import { DriveForm } from "../drive-form";
import { saveDrive } from "../actions";
import { getSettings } from "@/lib/settings";
import { describeDefaultRule } from "@/lib/proctoring";

export const metadata = { title: "New drive" };

export default async function NewDrivePage() {
  await requireStaff("drives.manage");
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
        assessments: { where: { status: { in: ["PUBLISHED", "ACTIVE"] } }, orderBy: { publishedAt: "desc" }, take: 1, select: { title: true, version: true } },
      },
    }),
  ]);
  const defaultTabRule = describeDefaultRule(await getSettings());
  return (
    <>
      <PageHeader title="New recruitment drive" breadcrumb={<Link href="/console/drives">Recruitment drives</Link>} />
      <DriveForm
        action={saveDrive.bind(null, null)}
        defaultTabRule={defaultTabRule}
        assessments={assessments}
        jobRoles={roles.map((r) => ({
          id: r.id,
          name: r.name,
          approved: r._count.questions,
          liveTest: r.assessments[0] ? `${r.assessments[0].title} (v${r.assessments[0].version})` : null,
        }))}
      />
    </>
  );
}
