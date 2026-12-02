/**
 * Seed: bootstrap System Admin + a small demo drive so you can click through end-to-end.
 *   npm run db:seed
 * Idempotent: safe to run more than once.
 */
import { PrismaClient, type Prisma } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.SEED_ADMIN_EMAIL ?? "admin@example.com").toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD ?? "ChangeMe!12345";
  const admin = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name: "System Admin", role: "SYSTEM_ADMIN", passwordHash: await bcrypt.hash(password, 12) },
  });
  console.log(`✔ System admin: ${email}`);

  const role = await prisma.jobRole.upsert({
    where: { name: "Software Engineer" },
    update: {},
    create: { name: "Software Engineer", description: "Fresher. Aptitude, programming basics, SQL, HTTP, operating systems." },
  });
  console.log(`✔ Job role bank: ${role.name}`);

  if (await prisma.drive.findUnique({ where: { code: "demo-drive" } })) {
    console.log("✔ Demo drive already exists — skipping demo data");
    return;
  }

  const mcq = (stem: string, options: string[], correct: number, difficulty: "EASY" | "MEDIUM" | "HARD", topic: string): Prisma.QuestionCreateInput => ({
    type: "SINGLE_CHOICE",
    stem,
    options: options.map((text, i) => ({ id: "abcd"[i], text })),
    correctOptionIds: ["abcd"[correct]],
    marks: 1,
    negativeMarks: 0.25,
    difficulty,
    topic,
    subject: "Aptitude",
    status: "APPROVED",
    source: "MANUAL",
    jobRole: { connect: { id: role.id } },
    createdBy: { connect: { id: admin.id } },
  });

  const aptitude = await Promise.all(
    [
      mcq("A train 120 m long passes a pole in 6 seconds. What is its speed in km/h?", ["60", "72", "80", "90"], 1, "EASY", "Speed & distance"),
      mcq("If 3x + 5 = 20, what is x?", ["3", "4", "5", "6"], 2, "EASY", "Algebra"),
      mcq("What is 15% of 240?", ["32", "36", "38", "40"], 1, "EASY", "Percentages"),
      mcq("A shop gives a 20% discount and still makes 20% profit. If the cost price is ₹400, what is the marked price?", ["₹560", "₹580", "₹600", "₹640"], 2, "MEDIUM", "Profit & loss"),
      mcq("The average of five numbers is 18. If one number is removed the average becomes 16. Which number was removed?", ["24", "26", "28", "30"], 1, "MEDIUM", "Averages"),
      mcq("Two pipes fill a tank in 12 and 18 hours. Together, how long do they take?", ["6.8 h", "7.2 h", "7.5 h", "8 h"], 1, "MEDIUM", "Time & work"),
      mcq("How many ways can the letters of the word 'LEVEL' be arranged?", ["20", "30", "60", "120"], 1, "HARD", "Permutations"),
      mcq("A sum doubles in 5 years at simple interest. In how many years will it become 4 times?", ["10", "12", "15", "20"], 2, "HARD", "Interest"),
    ].map((data) => prisma.question.create({ data })),
  );

  const tech = await Promise.all([
    prisma.question.create({
      data: {
        type: "MULTIPLE_CHOICE",
        stem: "Which of the following are valid HTTP methods? (Select all that apply)",
        options: [
          { id: "a", text: "GET" },
          { id: "b", text: "FETCH" },
          { id: "c", text: "PATCH" },
          { id: "d", text: "DELETE" },
        ],
        correctOptionIds: ["a", "c", "d"],
        marks: 2,
        difficulty: "EASY",
        topic: "HTTP",
        subject: "Technical",
        status: "APPROVED",
        jobRoleId: role.id,
        createdById: admin.id,
      },
    }),
    prisma.question.create({
      data: {
        type: "TRUE_FALSE",
        stem: "In SQL, a LEFT JOIN returns all rows from the left table even when there is no match in the right table.",
        options: [
          { id: "t", text: "True" },
          { id: "f", text: "False" },
        ],
        correctOptionIds: ["t"],
        marks: 2,
        difficulty: "EASY",
        topic: "SQL",
        subject: "Technical",
        status: "APPROVED",
        jobRoleId: role.id,
        createdById: admin.id,
      },
    }),
    prisma.question.create({
      data: {
        type: "SUBJECTIVE",
        stem: "Explain the difference between a process and a thread. Give one situation where you would prefer threads over processes.",
        expectedAnswer:
          "A process is an independent program in execution with its own memory space; a thread is a unit of execution within a process that shares the process's memory and resources. Threads are lighter to create and switch, and communicate via shared memory, but a crash or memory corruption can affect the whole process. Prefer threads for concurrent tasks that share data closely, e.g. a web server handling many requests on shared caches, or UI + background work in one app.",
        rubric: [
          { criterion: "Defines process correctly (own address space/resources)", maxMarks: 2, description: "" },
          { criterion: "Defines thread correctly (shares process memory)", maxMarks: 2, description: "" },
          { criterion: "Relevant trade-off or valid example of preferring threads", maxMarks: 1, description: "" },
        ],
        marks: 5,
        minWords: 40,
        maxWords: 250,
        difficulty: "MEDIUM",
        topic: "Operating systems",
        subject: "Technical",
        status: "APPROVED",
        jobRoleId: role.id,
        createdById: admin.id,
      },
    }),
  ]);

  const assessment = await prisma.assessment.create({
    data: {
      title: "Demo — Software Engineer Assessment",
      jobRoleId: role.id,
      durationMinutes: 30,
      passPercentage: 60,
      conditionalPercentage: 50,
      negativeMarking: true,
      createdById: admin.id,
      sections: {
        create: [
          {
            title: "Aptitude",
            order: 0,
            questionCount: 6,
            difficultyMix: { EASY: 2, MEDIUM: 2, HARD: 2 },
            pool: { create: aptitude.map((q) => ({ questionId: q.id })) },
          },
          {
            title: "Technical",
            order: 1,
            questionCount: 3,
            minPercentage: 30,
            pool: { create: tech.map((q) => ({ questionId: q.id })) },
          },
        ],
      },
    },
  });

  // Publish with snapshot (same shape the Publish action writes)
  await prisma.assessment.update({
    where: { id: assessment.id },
    data: {
      status: "PUBLISHED",
      publishedAt: new Date(),
      publishedSnapshot: {
        version: 1,
        totalMarks: 6 + 9,
        totalQuestions: 9,
        questionTypes: ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SUBJECTIVE"],
        sections: [
          { title: "Aptitude", questionCount: 6 },
          { title: "Technical", questionCount: 3 },
        ],
        publishedById: admin.id,
        publishedAt: new Date().toISOString(),
      },
    },
  });

  await prisma.drive.create({
    data: {
      code: "demo-drive",
      name: "Demo Campus Drive 2027",
      description: "A demo drive created by the seed script. Register with any details to try the candidate experience.",
      status: "OPEN",
      assessmentId: assessment.id,
      createdById: admin.id,
    },
  });
  console.log("✔ Demo drive: /drive/demo-drive");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
