import { PrismaClient } from "@prisma/client";

/**
 * One PrismaClient per Node process. Pool size per process is controlled by
 * `connection_limit` in DATABASE_URL; PgBouncer multiplexes all processes onto a
 * small number of real Postgres connections (transaction pooling).
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
