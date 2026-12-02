import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { PageHeader } from "@/components/ui/card";
import { DriveForm } from "../drive-form";
import { saveDrive } from "../actions";

export const metadata = { title: "New drive" };

export default async function NewDrivePage() {
  await requireStaff("drives.manage");
  const assessments = await prisma.assessment.findMany({
    where: { status: { not: "ARCHIVED" } },
    select: { id: true, title: true, status: true, version: true },
    orderBy: { updatedAt: "desc" },
  });
  return (
    <>
      <PageHeader title="New recruitment drive" breadcrumb={<Link href="/console/drives">Recruitment drives</Link>} />
      <DriveForm action={saveDrive.bind(null, null)} assessments={assessments} />
    </>
  );
}
