/**
 * Creates the standard role-wise question banks and (optionally) fills them with AI questions.
 *
 *   npx tsx --env-file=.env scripts/setup-role-banks.ts                       # create/update the 4 roles only
 *   npx tsx --env-file=.env scripts/setup-role-banks.ts --delete-unassigned   # + remove old questions that have no role
 *   npx tsx --env-file=.env scripts/setup-role-banks.ts --generate            # + AI-generate questions per role/topic
 *   npx tsx --env-file=.env scripts/setup-role-banks.ts --generate --per-topic=6 --only="QA Engineer"
 *
 * Generated questions are auto-approved and stay inside their own role bank.
 * Old questions already used in a test are archived (results stay intact) instead of deleted.
 */
import { prisma } from "../src/lib/db";
import { generateBatch } from "../src/lib/ai/generate-batch";
import type { QuestionTypeT } from "../src/lib/types";

type Topic = { subject: string; topic: string; type?: QuestionTypeT; marks?: number };
const ROLES: { name: string; description: string; topics: Topic[] }[] = [
  {
    name: "Full-stack Developer",
    description:
      "Fresher / junior full-stack engineer. JavaScript & TypeScript, React / Next.js, Node.js & REST APIs, SQL (PostgreSQL), Git, data structures & algorithms, web fundamentals (HTTP, security basics).",
    topics: [
      { subject: "Programming", topic: "JavaScript & TypeScript fundamentals" },
      { subject: "Frontend", topic: "React and Next.js (components, hooks, routing, rendering)" },
      { subject: "Backend", topic: "Node.js, Express and REST API design" },
      { subject: "Databases", topic: "SQL and PostgreSQL (joins, indexes, transactions)" },
      { subject: "Computer Science", topic: "Data structures, algorithms and time complexity" },
      { subject: "Web", topic: "HTTP, browsers, authentication and web security basics" },
      { subject: "Practical", topic: "Explain how you would design a small full-stack feature end to end", type: "SUBJECTIVE", marks: 5 },
    ],
  },
  {
    name: "Sales Executive",
    description:
      "Entry-level B2B/B2C sales executive. Prospecting, lead qualification, objection handling, negotiation, CRM usage, communication, sales math (targets, discounts, commission) and customer focus.",
    topics: [
      { subject: "Sales", topic: "Sales process, prospecting and lead qualification" },
      { subject: "Sales", topic: "Objection handling and negotiation" },
      { subject: "Communication", topic: "Business communication, email and phone etiquette" },
      { subject: "Aptitude", topic: "Sales math: percentages, discounts, margins, targets and commission" },
      { subject: "Tools", topic: "CRM usage, pipeline stages and follow-up discipline" },
      { subject: "Situational", topic: "Customer-handling situational judgement" },
      { subject: "Practical", topic: "Write a short pitch to a prospect who says the price is too high", type: "SUBJECTIVE", marks: 5 },
    ],
  },
  {
    name: "HR Executive",
    description:
      "Entry-level HR executive / recruiter. Recruitment & onboarding, Indian labour law basics (PF, ESI, gratuity, leave), payroll basics, employee relations, HR policies, MS Excel, communication and ethics.",
    topics: [
      { subject: "Recruitment", topic: "Sourcing, screening, interviewing and onboarding" },
      { subject: "Compliance", topic: "Indian labour law basics: PF, ESI, gratuity, leave, notice period" },
      { subject: "Payroll", topic: "Payroll components: CTC, gross, net, deductions" },
      { subject: "Employee relations", topic: "Grievance handling, engagement and HR policies" },
      { subject: "Tools", topic: "MS Excel for HR (lookups, pivots, formulas)" },
      { subject: "Situational", topic: "HR ethics and confidentiality situations" },
      { subject: "Practical", topic: "How would you handle a candidate who declines an offer on joining day?", type: "SUBJECTIVE", marks: 5 },
    ],
  },
  {
    name: "QA Engineer",
    description:
      "Fresher / junior QA engineer. Testing fundamentals (STLC, levels, types), test case design techniques, defect life cycle, manual & API testing, automation basics (Selenium / Playwright), SQL for testers, Agile.",
    topics: [
      { subject: "Testing", topic: "SDLC, STLC, test levels and test types" },
      { subject: "Testing", topic: "Test case design: boundary values, equivalence partitioning, decision tables" },
      { subject: "Testing", topic: "Defect life cycle, severity vs priority and bug reporting" },
      { subject: "Automation", topic: "Automation basics with Selenium / Playwright and locators" },
      { subject: "API", topic: "API testing with Postman: methods, status codes, assertions" },
      { subject: "Databases", topic: "SQL queries for testers" },
      { subject: "Practical", topic: "Write test cases for a login page", type: "SUBJECTIVE", marks: 5 },
    ],
  },
];

const args = process.argv.slice(2);
const flag = (k: string) => args.includes(`--${k}`);
const opt = (k: string) => args.find((a) => a.startsWith(`--${k}=`))?.split("=").slice(1).join("=");

async function main() {
  const admin = await prisma.user.findFirst({ where: { role: "SYSTEM_ADMIN", active: true }, orderBy: { createdAt: "asc" } });
  if (!admin) throw new Error("No active System admin found — run `npm run db:seed` first.");

  // 1) roles
  const roleIds = new Map<string, string>();
  for (const r of ROLES) {
    const row = await prisma.jobRole.upsert({
      where: { name: r.name },
      update: { description: r.description, active: true },
      create: { name: r.name, description: r.description, active: true },
    });
    roleIds.set(r.name, row.id);
    console.log(`✔ Role bank: ${r.name}`);
  }

  // 2) old unassigned questions
  if (flag("delete-unassigned")) {
    const rows = await prisma.question.findMany({ where: { jobRoleId: null }, select: { id: true, _count: { select: { attemptQuestions: true } } } });
    const unused = rows.filter((r) => r._count.attemptQuestions === 0).map((r) => r.id);
    const used = rows.filter((r) => r._count.attemptQuestions > 0).map((r) => r.id);
    // detach from draft pools; questions still in published pools are archived instead
    await prisma.sectionQuestion.deleteMany({ where: { questionId: { in: unused }, section: { assessment: { status: { in: ["DRAFT", "REVIEW"] } } } } });
    const pooled = new Set((await prisma.sectionQuestion.findMany({ where: { questionId: { in: unused } }, select: { questionId: true } })).map((p) => p.questionId));
    const del = unused.filter((id) => !pooled.has(id));
    const arch = [...used, ...unused.filter((id) => pooled.has(id))];
    if (del.length) await prisma.question.deleteMany({ where: { id: { in: del } } });
    if (arch.length) await prisma.question.updateMany({ where: { id: { in: arch } }, data: { status: "ARCHIVED" } });
    console.log(`✔ Old unassigned questions: ${del.length} deleted, ${arch.length} archived (used in tests / published pools).`);
  }

  // 3) AI generation
  if (flag("generate")) {
    if (!process.env.OPENAI_API_KEY) throw new Error("OPENAI_API_KEY is not set in .env");
    const per = Math.max(3, Math.min(15, Number(opt("per-topic") ?? 5)));
    const only = opt("only");
    // mix ≈ 40% easy, 40% medium, 20% hard
    const hard = Math.max(1, Math.round(per * 0.2));
    const easy = Math.ceil((per - hard) / 2);
    const medium = per - hard - easy;
    for (const r of ROLES) {
      if (only && r.name !== only) continue;
      const jobRoleId = roleIds.get(r.name)!;
      for (const t of r.topics) {
        const subjective = t.type === "SUBJECTIVE";
        const plan = subjective
          ? [{ difficulty: "MEDIUM" as const, count: 2 }]
          : [
              { difficulty: "EASY" as const, count: easy },
              { difficulty: "MEDIUM" as const, count: medium },
              { difficulty: "HARD" as const, count: hard },
            ].filter((p) => p.count > 0);
        process.stdout.write(`  … ${r.name} › ${t.topic} `);
        try {
          const res = await generateBatch(
            {
              subject: t.subject,
              jobRoleId,
              jobRole: r.name,
              topic: t.topic,
              type: t.type ?? "SINGLE_CHOICE",
              marks: t.marks ?? 1,
              context: `Campus hiring test for ${r.name} (freshers). ${r.description}`,
              language: "English",
            },
            plan,
            admin.id,
            { autoApprove: true },
          );
          console.log(`→ ${res.approved || res.created?.length || 0} questions`);
        } catch (err) {
          console.log(`✖ ${(err as Error).message}`);
        }
      }
    }
  }

  const counts = await prisma.question.groupBy({ by: ["jobRoleId", "status"], _count: true, where: { jobRoleId: { in: [...roleIds.values()] } } });
  console.log("\nBank summary:");
  for (const [name, id] of roleIds) {
    const c = counts.filter((x) => x.jobRoleId === id);
    const tot = c.reduce((a, x) => a + x._count, 0);
    const appr = c.find((x) => x.status === "APPROVED")?._count ?? 0;
    console.log(`  ${name.padEnd(22)} ${String(tot).padStart(4)} questions (${appr} approved)`);
  }
  console.log("\nNext: Console → Assessments → pick a job role for each assessment (Job role column), then build sections from that role's bank.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
