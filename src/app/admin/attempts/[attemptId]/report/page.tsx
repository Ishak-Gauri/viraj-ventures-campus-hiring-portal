import { notFound, redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/** /admin/attempts/{attemptId}/report → the candidate's full report in the console (staff only). */
export default async function AttemptReportRedirect({ params }: { params: Promise<{ attemptId: string }> }) {
  await requireStaff("candidates.view");
  const { attemptId } = await params;
  const attempt = await prisma.attempt.findUnique({ where: { id: attemptId }, select: { candidateId: true } });
  if (!attempt) notFound();
  redirect(`/console/candidates/${attempt.candidateId}`);
}
