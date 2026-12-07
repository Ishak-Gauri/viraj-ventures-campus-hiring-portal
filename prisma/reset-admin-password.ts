/**
 * Forgot the admin password? Run on the server, in the project folder:
 *   npm run admin:reset-password
 * Sets a new temporary password for the admin account and prints it once (terminal only).
 * If there is more than one admin, pick one:  ADMIN_EMAIL=you@example.com npm run admin:reset-password
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";

const prisma = new PrismaClient();

function tempPassword() {
  // Always has upper, lower and a digit so it passes the password rule.
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const chars = [...randomBytes(12)].map((b) => alphabet[b % alphabet.length]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}-Ab7`;
}

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const admins = await prisma.user.findMany({
    where: { role: "SYSTEM_ADMIN", ...(email ? { email } : {}) },
    orderBy: { createdAt: "asc" },
    select: { id: true, email: true },
  });
  if (admins.length === 0) {
    console.error(email ? `No admin account with email ${email}.` : "No admin account found. Run: npm run db:seed");
    process.exitCode = 1;
    return;
  }
  if (admins.length > 1) {
    console.error("More than one admin account. Choose one:");
    for (const a of admins) console.error(`  ADMIN_EMAIL=${a.email} npm run admin:reset-password`);
    process.exitCode = 1;
    return;
  }
  const pwd = tempPassword();
  await prisma.user.update({ where: { id: admins[0].id }, data: { passwordHash: await bcrypt.hash(pwd, 12), active: true } });
  await prisma.auditLog
    .create({ data: { actorType: "SYSTEM", action: "user.password_reset", targetType: "User", targetId: admins[0].id, metadata: { via: "cli" } } })
    .catch(() => undefined); // audit is best-effort here
  console.log(`Admin email:        ${admins[0].email}`);
  console.log(`Temporary password: ${pwd}`);
  console.log("Sign in, then change it under Admin account → Change password.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
