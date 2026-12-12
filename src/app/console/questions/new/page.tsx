import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/card";
import { QuestionForm } from "../question-form";
import { saveQuestion } from "../actions";

export const metadata = { title: "New question" };

type SP = { role?: string; section?: string; subject?: string; saved?: string };

export default async function NewQuestionPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("questions.manage");
  const sp = await searchParams;

  // From a test paper: write straight into one of its sections
  const section = sp.section
    ? await prisma.section.findUnique({
        where: { id: sp.section },
        select: { id: true, title: true, assessment: { select: { id: true, title: true, status: true, jobRole: { select: { id: true, name: true } } } } },
      })
    : null;
  const target =
    section && ["DRAFT", "REVIEW"].includes(section.assessment.status) && section.assessment.jobRole
      ? { sectionId: section.id, sectionTitle: section.title, assessmentId: section.assessment.id, assessmentTitle: section.assessment.title }
      : null;
  const role = target
    ? section!.assessment.jobRole
    : sp.role
      ? await prisma.jobRole.findUnique({ where: { id: sp.role }, select: { id: true, name: true } })
      : null;
  const savedNote = sp.saved === "approved" ? "Saved and approved. Write the next one." : sp.saved === "draft" ? "Saved as a draft. Write the next one." : null;

  return (
    <>
      <PageHeader
        title={target ? `New question · ${target.sectionTitle}` : "New question"}
        breadcrumb={
          target ? (
            <Link href={`/console/assessments/${target.assessmentId}#section-${target.sectionId}`}>{target.assessmentTitle}</Link>
          ) : role ? (
            <Link href={`/console/banks/${role.id}`}>{role.name} bank</Link>
          ) : (
            <Link href="/console/banks">Role banks</Link>
          )
        }
        description={target ? "The question is saved in the role bank and added to this section." : "Pick the job role and section. New questions start as drafts unless you approve them now."}
      />
      <QuestionForm
        key={`${sp.saved ?? ""}-${Date.now()}`}
        action={saveQuestion.bind(null, null)}
        defaultRole={role}
        target={target}
        canApprove
        savedNote={savedNote}
        initialSubject={!target && sp.subject ? sp.subject.slice(0, 120) : undefined}
      />
    </>
  );
}
