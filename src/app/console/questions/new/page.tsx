import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { PageHeader } from "@/components/ui/card";
import { QuestionForm } from "../question-form";
import { saveQuestion } from "../actions";

export const metadata = { title: "New question" };

export default async function NewQuestionPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  await requireStaff("questions.manage");
  const { role } = await searchParams;
  const roles = await prisma.jobRole.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
  return (
    <>
      <PageHeader title="New question" breadcrumb={role ? <Link href={`/console/banks/${role}`}>Role bank</Link> : <Link href="/console/questions">Question bank</Link>} description="New questions start as Draft and must be approved before use." />
      <QuestionForm action={saveQuestion.bind(null, null)} roles={roles} defaultRoleId={role} />
    </>
  );
}
