/** Gives existing candidates a Candidate ID. Run once:  npx tsx --env-file=.env scripts/backfill-candidate-codes.ts */
import { PrismaClient } from "@prisma/client";
import { newCandidateCode } from "../src/lib/candidate-code";

const prisma = new PrismaClient();

async function main() {
  const rows = await prisma.candidate.findMany({ where: { candidateCode: null }, select: { id: true } });
  let n = 0;
  for (const r of rows) {
    for (let tries = 0; tries < 5; tries++) {
      try {
        await prisma.candidate.update({ where: { id: r.id }, data: { candidateCode: newCandidateCode() } });
        n++;
        break;
      } catch {
        /* collision — retry */
      }
    }
  }
  console.log(`✔ Candidate IDs assigned: ${n}`);
}

main().finally(() => prisma.$disconnect());
