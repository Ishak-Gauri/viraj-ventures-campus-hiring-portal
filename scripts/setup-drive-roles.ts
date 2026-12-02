/**
 * Adds role-bank roles to a drive (multi-role drive). For each role, the latest published
 * test is used; if none exists, a standard test is built from the role's bank and published.
 *
 *   npx tsx --env-file=.env scripts/setup-drive-roles.ts                      # list drives
 *   npx tsx --env-file=.env scripts/setup-drive-roles.ts --drive=demo-2027 --open
 *   npx tsx --env-file=.env scripts/setup-drive-roles.ts --drive=demo-2027 --roles="QA Engineer,Sales Executive"
 */
import { prisma } from "../src/lib/db";
import { addJobRolesToDrive } from "../src/lib/role-setup";

const args = process.argv.slice(2);
const opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.split("=").slice(1).join("=");

async function main() {
  const code = opt("drive");
  if (!code) {
    const drives = await prisma.drive.findMany({ orderBy: { createdAt: "desc" }, select: { code: true, name: true, status: true, roles: { select: { title: true } } } });
    console.log("Drives (use --drive=CODE):");
    for (const d of drives) console.log(`  ${d.code.padEnd(24)} ${d.status.padEnd(9)} ${d.name}  [roles: ${d.roles.map((r) => r.title).join(", ") || "none"}]`);
    return;
  }
  const admin = await prisma.user.findFirst({ where: { role: "SYSTEM_ADMIN", active: true }, orderBy: { createdAt: "asc" } });
  if (!admin) throw new Error("No active System admin found.");
  const drive = await prisma.drive.findUnique({ where: { code: code.toLowerCase() } });
  if (!drive) throw new Error(`Drive "${code}" not found. Run without --drive to list drives.`);

  const wanted = opt("roles")?.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const roles = await prisma.jobRole.findMany({ where: { active: true }, select: { id: true, name: true } });
  const pick = wanted ? roles.filter((r) => wanted.includes(r.name.toLowerCase())) : roles;
  if (!pick.length) throw new Error("No matching role banks.");

  const r = await addJobRolesToDrive(drive.id, pick.map((x) => x.id), admin.id);
  if (r.builtTests.length) console.log(`✔ Built & published: ${r.builtTests.join(", ")}`);
  if (r.added.length) console.log(`✔ Added to "${drive.name}": ${r.added.join(", ")}`);
  if (r.skipped.length) console.log(`• Already in drive: ${r.skipped.join(", ")}`);
  for (const e of r.errors) console.log(`✖ ${e}`);

  if (args.includes("--open") && drive.status !== "OPEN") {
    await prisma.drive.update({ where: { id: drive.id }, data: { status: "OPEN" } });
    console.log("✔ Drive opened for registration");
  }
  const final = await prisma.driveRole.findMany({
    where: { driveId: drive.id },
    orderBy: { order: "asc" },
    select: { title: true, assessment: { select: { title: true, status: true, durationMinutes: true, publishedSnapshot: true } } },
  });
  console.log(`\nRoles in "${drive.name}" (/drive/${drive.code}):`);
  for (const x of final) {
    const q = (x.assessment.publishedSnapshot as { totalQuestions?: number } | null)?.totalQuestions ?? "—";
    console.log(`  ${x.title.padEnd(24)} ${x.assessment.title} · ${x.assessment.status} · ${x.assessment.durationMinutes} min · ${q} Q`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
