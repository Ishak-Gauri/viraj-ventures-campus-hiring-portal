import Link from "next/link";
import { assessmentIdFromParam } from "@/lib/assessment-slug";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { PageHeader } from "@/components/ui/card";
import { AssessmentForm } from "../../assessment-form";
import { updateAssessment } from "../../actions";

export const metadata = { title: "Edit test settings" };

/** Test settings on their own page: role, title, time, pass marks, instructions, shuffling. */
export default async function EditAssessmentPage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff("assessments.manage");
  const id = await assessmentIdFromParam((await params).id, "/edit");
  const a = await prisma.assessment.findUnique({ where: { id }, include: { jobRole: { select: { id: true, name: true } } } });
  if (!a) notFound();
  const editable = a.status === "DRAFT" || a.status === "REVIEW";
  return (
    <>
      <PageHeader
        title="Test settings"
        breadcrumb={<Link href={`/console/assessments/${a.slug ?? a.id}`}>{a.title}</Link>}
        description={
          editable
            ? "Change the job role, title, time, pass marks and instructions. Sections and questions are on the test page."
            : "This test is published, so its settings are read-only. Test time can still be changed from the Assessments list. For other changes, make a new version."
        }
      />
      <div>
        <AssessmentForm
          action={updateAssessment.bind(null, a.id)}
          readOnly={!editable}
          initialRole={a.jobRole}
          values={{
            jobRoleId: a.jobRoleId ?? "",
            title: a.title,
            description: a.description ?? "",
            instructions: a.instructions ?? "",
            durationMinutes: a.durationMinutes,
            passPercentage: a.passPercentage,
            conditionalPercentage: a.conditionalPercentage,
            negativeMarking: a.negativeMarking,
            useSectionWeightage: a.useSectionWeightage,
            shuffleQuestions: a.shuffleQuestions,
            shuffleOptions: a.shuffleOptions,
          }}
        />
      </div>
    </>
  );
}
