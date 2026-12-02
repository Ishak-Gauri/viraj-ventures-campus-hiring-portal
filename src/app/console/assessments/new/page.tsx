import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/card";
import { AssessmentForm } from "../assessment-form";
import { createAssessment } from "../actions";

export const metadata = { title: "New assessment" };

export default async function NewAssessmentPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  await requireStaff("assessments.manage");
  const { role } = await searchParams;
  const roles = await prisma.jobRole.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  return (
    <>
      <PageHeader title="New assessment" breadcrumb={<Link href="/console/assessments">Assessments</Link>} description="Create the assessment, then add sections and question pools." />
      <div className="max-w-3xl">
        <AssessmentForm action={createAssessment} submitLabel="Create assessment" roles={roles} defaultRoleId={role} />
      </div>
    </>
  );
}
