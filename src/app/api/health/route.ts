import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Liveness/readiness probe for load balancers and monitoring. */
export async function GET() {
  const t0 = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok", db: "ok", dbLatencyMs: Date.now() - t0, pid: process.pid });
  } catch {
    return Response.json({ status: "degraded", db: "down" }, { status: 503 });
  }
}
