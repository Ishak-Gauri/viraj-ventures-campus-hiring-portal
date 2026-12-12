import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/card";
import { AssessmentForm } from "../assessment-form";
import { createAssessment } from "../actions";

export const metadata = { title: "New test paper" };

export default async function NewAssessmentPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  await requireStaff("assessments.manage");
  const { role } = await searchParams;
  // "New test" from a role bank opens with that role picked. Other roles are searched in the form.
  const initialRole = role ? await prisma.jobRole.findUnique({ where: { id: role }, select: { id: true, name: true } }) : null;
  return (
    <>
      <PageHeader title="New test paper" breadcrumb={<Link href="/console/assessments">Test papers</Link>} description="Step 1: fill in the details below. Step 2: on the next page add sections and questions (from the role bank or with AI)." />
      <div>
        <AssessmentForm action={createAssessment} submitLabel="Create test →" withPicker initialRole={initialRole} />
      </div>
    </>
  );
}
