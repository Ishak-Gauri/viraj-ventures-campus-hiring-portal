import { prisma } from "@/lib/db";
import { bankPools } from "@/lib/role-setup";
import {
  DEFAULT_TOTAL,
  autoSplit,
  countsFromSnapshot,
} from "@/lib/role-test-counts";
import { RoleTestForm } from "./role-test-form";

/**
 * Server component for the drive page: put it inside each role's row.
 *   <RoleTestEditor driveId={drive.id} roleId={role.id} />
 * It loads the role's current test and the question bank by itself.
 */
export async function RoleTestEditor({
  driveId,
  roleId,
}: {
  driveId: string;
  roleId: string;
}) {
  const role = await prisma.driveRole.findFirst({
    where: { id: roleId, driveId },
    select: {
      id: true,
      title: true,
      assessment: {
        select: { title: true, jobRoleId: true, publishedSnapshot: true },
      },
    },
  });
  if (!role) return null;
  const jobRoleId = role.assessment.jobRoleId;
  if (!jobRoleId)
    return (
      <p className="mt-3 text-xs text-slate-500">
        This role uses a hand-made test. Change its questions under Test papers.
      </p>
    );

  const [pools, registered] = await Promise.all([
    bankPools([jobRoleId]),
    prisma.candidate.count({ where: { roleId } }),
  ]);
  const p = pools[jobRoleId];
  const snap = (role.assessment.publishedSnapshot ?? null) as {
    totalQuestions?: number;
  } | null;
  const current =
    countsFromSnapshot(role.assessment.publishedSnapshot) ??
    autoSplit(snap?.totalQuestions ?? DEFAULT_TOTAL, p);
  return (
    <RoleTestForm
      driveId={driveId}
      driveRoleId={role.id}
      roleName={role.title}
      testTitle={role.assessment.title}
      pools={p}
      current={current}
      locked={registered}
    />
  );
}
