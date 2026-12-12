/**
 * Scale test data — NO AI / OpenAI calls, no tokens used. Everything is generated from templates and maths
 * (aptitude answers are calculated, so they are correct).
 *
 *   npm run db:seed:scale                       # 10 role banks × 1,000 questions, 3 papers each, 20 drives, 10,000 students
 *   npm run db:seed:scale -- --roles=4 --questions=500 --candidates=2000
 *   npm run db:seed:scale -- --no-papers        # only role banks + questions (no papers, drives or students)
 *   npm run db:seed:scale -- --no-candidates    # banks, papers and drives, but no students
 *   npm run db:seed:scale -- --clean            # delete everything this script created, nothing else
 *
 * Students: ~15% registered only, ~5% submitted (result pending), ~80% evaluated with section scores and some HR decisions.
 * Evaluated rows have scores but no per-question answers (those come only from real test sittings).
 *
 * Everything is tagged so it can be removed safely:
 *   role banks "Demo · …", test papers "Demo · …", drive links "demo-scale-…", candidate IDs "VD…".
 * Refuses to run when NODE_ENV=production unless ALLOW_DEMO_SEED=1 (never seed fake students into a live system by accident).
 */
import { randomUUID } from "node:crypto";
import { PrismaClient, type Prisma } from "@prisma/client";

const prisma = new PrismaClient();
const ROLE_PREFIX = "Demo · ";
const DRIVE_PREFIX = "demo-scale-";
const CODE_PREFIX = "VD";

// ───────────────────────── options ─────────────────────────
function arg(name: string, def: number): number {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  const n = hit ? Number(hit.split("=")[1]) : def;
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : def;
}
const flag = (name: string) => process.argv.includes(`--${name}`);
const OPT = {
  roles: Math.min(arg("roles", 10), 10),
  questions: Math.min(arg("questions", 1000), 20000),
  papers: flag("no-papers") ? 0 : Math.min(arg("papers", 3), 10),
  drives: flag("no-papers") ? 0 : Math.min(arg("drives", 20), 500),
  candidates: flag("no-papers") || flag("no-candidates") ? 0 : Math.min(arg("candidates", 10000), 100000),
  clean: flag("clean"),
};

// ───────────────────────── random (repeatable) ─────────────────────────
let seed = 20261212;
function rnd(): number {
  // mulberry32
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)];
function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

// ───────────────────────── content ─────────────────────────
type Pair = [term: string, meaning: string];
const ROLES: { name: string; area: string; pairs: Pair[] }[] = [
  {
    name: "Full-stack Developer",
    area: "web application",
    pairs: [
      ["useEffect", "runs side effects after a React component renders"],
      ["useMemo", "remembers a calculated value until its inputs change"],
      ["REST", "an API style that uses HTTP verbs on resource URLs"],
      ["JWT", "a signed token that carries claims about a user"],
      ["CORS", "browser rules for calling an API on another origin"],
      ["Index (SQL)", "a structure that makes lookups on a column faster"],
      ["Foreign key", "a column that must match a row in another table"],
      ["Middleware", "code that runs between the request and the route handler"],
      ["Server-side rendering", "building the page HTML on the server for each request"],
      ["Debounce", "waiting until input stops before running an action"],
      ["Migration", "a versioned change to the database schema"],
      ["Promise", "an object for a value that will be ready later"],
    ],
  },
  {
    name: "QA Engineer",
    area: "software testing",
    pairs: [
      ["Regression testing", "re-checking old features after a change"],
      ["Smoke testing", "a quick check that the main flows work at all"],
      ["Boundary value analysis", "testing at the edges of allowed input ranges"],
      ["Equivalence partitioning", "grouping inputs that should behave the same"],
      ["Test case", "steps, data and the expected result for one check"],
      ["Bug severity", "how badly a defect affects the system"],
      ["Bug priority", "how soon a defect should be fixed"],
      ["Exploratory testing", "learning and testing the product at the same time"],
      ["Test automation", "using scripts to run checks without a person"],
      ["UAT", "testing by the end users before go-live"],
      ["Load testing", "checking behaviour under expected heavy use"],
      ["Traceability matrix", "a map from requirements to the tests that cover them"],
    ],
  },
  {
    name: "Data Analyst",
    area: "business reporting",
    pairs: [
      ["Median", "the middle value when data is sorted"],
      ["Outlier", "a value far away from most of the data"],
      ["Pivot table", "a summary that groups and totals rows by fields"],
      ["JOIN", "combining rows from two tables on a matching key"],
      ["GROUP BY", "collecting rows with the same value to aggregate them"],
      ["Correlation", "how strongly two measures move together"],
      ["Dashboard", "a screen of key charts and numbers to monitor"],
      ["Data cleaning", "fixing or removing wrong and missing values"],
      ["KPI", "a measure that shows progress towards a goal"],
      ["Histogram", "a chart of how often values fall in each range"],
      ["Standard deviation", "how spread out values are around the mean"],
      ["ETL", "extracting, transforming and loading data into a store"],
    ],
  },
  {
    name: "HR Executive",
    area: "people operations",
    pairs: [
      ["Onboarding", "helping a new joiner settle into the company"],
      ["Attrition", "employees leaving the organisation over time"],
      ["CTC", "the total yearly cost of an employee to the company"],
      ["Notice period", "time an employee works after resigning"],
      ["Appraisal", "a regular review of an employee's performance"],
      ["Job description", "a summary of a role's duties and needs"],
      ["Offer letter", "a written job offer with terms and pay"],
      ["Exit interview", "a talk with a leaving employee to learn why"],
      ["Payroll", "calculating and paying salaries"],
      ["Employee engagement", "how committed people feel to their work"],
      ["Background verification", "checking a candidate's past records and claims"],
      ["Probation", "a trial period at the start of employment"],
    ],
  },
  {
    name: "Sales Executive",
    area: "B2B sales",
    pairs: [
      ["Lead", "a person or company that may buy"],
      ["Pipeline", "all open deals and the stage each is in"],
      ["Conversion rate", "the share of leads that become customers"],
      ["Upselling", "selling a higher plan to an existing customer"],
      ["Cold call", "calling someone who has not shown interest yet"],
      ["Objection handling", "answering a buyer's doubts or concerns"],
      ["CRM", "software that tracks customers and deals"],
      ["Quota", "the sales target for a period"],
      ["Follow-up", "contacting a prospect again after a first talk"],
      ["Closing", "getting the buyer to agree to the deal"],
      ["Churn", "customers who stop buying"],
      ["Value proposition", "why a customer should choose your product"],
    ],
  },
  {
    name: "DevOps Engineer",
    area: "cloud infrastructure",
    pairs: [
      ["CI", "building and testing every change automatically"],
      ["CD", "releasing tested changes to servers automatically"],
      ["Container", "a packaged app with everything it needs to run"],
      ["Reverse proxy", "a server that forwards client requests to apps"],
      ["Load balancer", "spreads traffic across several servers"],
      ["Infrastructure as code", "managing servers through versioned config files"],
      ["Rollback", "going back to the last working release"],
      ["Monitoring", "watching metrics and logs to spot problems"],
      ["SSL certificate", "proves a site's identity and enables HTTPS"],
      ["Cron job", "a task that runs on a schedule"],
      ["Environment variable", "a setting passed to an app from outside the code"],
      ["Blue-green deployment", "switching traffic between two identical setups"],
    ],
  },
  {
    name: "UI/UX Designer",
    area: "product design",
    pairs: [
      ["Wireframe", "a simple layout sketch without visual detail"],
      ["Prototype", "a clickable model used to test a design"],
      ["Persona", "a profile of a typical user"],
      ["User flow", "the steps a user takes to finish a task"],
      ["Contrast", "the difference in brightness between text and background"],
      ["Design system", "shared components and rules for a product"],
      ["Usability test", "watching real users try a design"],
      ["Information architecture", "how content is organised and labelled"],
      ["Affordance", "a visual hint about how something can be used"],
      ["Heuristic review", "checking a design against known principles"],
      ["Accessibility", "making a product usable by people with disabilities"],
      ["Grid", "columns and spacing that align a layout"],
    ],
  },
  {
    name: "Business Development Associate",
    area: "partnerships",
    pairs: [
      ["Prospecting", "finding new potential clients"],
      ["Proposal", "a written offer of what you will deliver and the price"],
      ["Partnership", "two companies working together for shared benefit"],
      ["Market research", "studying customers and competitors"],
      ["Negotiation", "agreeing terms that work for both sides"],
      ["Account management", "looking after an existing client relationship"],
      ["Pitch", "a short presentation to win interest"],
      ["Revenue", "money earned from sales"],
      ["Margin", "the share of revenue left after costs"],
      ["Competitor analysis", "comparing rivals' products and prices"],
      ["Networking", "building useful professional contacts"],
      ["SWOT", "strengths, weaknesses, opportunities and threats"],
    ],
  },
  {
    name: "Customer Success Associate",
    area: "customer support",
    pairs: [
      ["NPS", "a score of how likely customers are to recommend you"],
      ["SLA", "the agreed response or resolution time"],
      ["Ticket", "a recorded customer request or problem"],
      ["Escalation", "passing an issue to a senior person or team"],
      ["Onboarding call", "a first session to set a new customer up"],
      ["Churn risk", "signs that a customer may leave"],
      ["Knowledge base", "self-help articles for customers"],
      ["First response time", "how long until the customer gets a first reply"],
      ["Renewal", "a customer continuing for another term"],
      ["Health score", "a measure of how well an account is doing"],
      ["Empathy", "understanding how the customer feels"],
      ["Root cause", "the underlying reason a problem happened"],
    ],
  },
  {
    name: "Software Engineer",
    area: "backend services",
    pairs: [
      ["Big-O", "how running time grows with input size"],
      ["Hash map", "stores key–value pairs for fast lookup"],
      ["Stack", "last in, first out collection"],
      ["Queue", "first in, first out collection"],
      ["Recursion", "a function that calls itself"],
      ["Deadlock", "two tasks waiting on each other forever"],
      ["Thread", "a path of execution inside a process"],
      ["Cache", "a fast store for recently used data"],
      ["Unit test", "checks one small piece of code in isolation"],
      ["Git rebase", "replaying commits on top of another branch"],
      ["Binary search", "finds an item by halving a sorted list"],
      ["Garbage collection", "freeing memory that is no longer used"],
    ],
  },
];
const COMPANIES = ["Viraaj Retail", "Nimbus Health", "Orbit Logistics", "Saffron Foods", "Kite Finance", "Lotus EdTech", "Ganga Motors", "Pixel Media", "Everest Travel", "Indus Energy"];
const SITUATIONS = ["a new customer portal", "an internal reporting tool", "a mobile ordering app", "a hiring platform", "a billing system", "an inventory tracker", "a support desk", "a loyalty programme"];
const FIRST = ["Aarav", "Diya", "Kabir", "Ananya", "Rohan", "Isha", "Vivaan", "Meera", "Arjun", "Sara", "Dev", "Tara", "Neil", "Riya", "Kunal", "Pooja", "Aditya", "Sneha", "Rahul", "Nisha", "Yash", "Kavya", "Harsh", "Simran", "Manav", "Aisha", "Varun", "Priya", "Om", "Zoya"];
const LAST = ["Sharma", "Patel", "Singh", "Gupta", "Verma", "Nair", "Rao", "Iyer", "Mehta", "Khan", "Joshi", "Bose", "Das", "Sen", "Reddy", "Kapoor", "Malhotra", "Chopra", "Mishra", "Pandey", "Thakur", "Gautam", "Yadav", "Jain"];
const COLLEGES = ["IIT Roorkee", "Quantum University", "DIT University", "Graphic Era University", "UPES Dehradun", "NIT Kurukshetra", "Amity University Noida", "Chandigarh University", "LPU Phagwara", "Galgotias University", "Sharda University", "JIIT Noida", "Thapar Institute", "Manipal University Jaipur", "Bennett University"];
const COURSES: [string, string[]][] = [
  ["B.Tech", ["CSE", "IT", "ECE", "ME"]],
  ["BCA", ["General"]],
  ["MCA", ["General"]],
  ["MBA", ["HR", "Marketing", "Finance"]],
  ["B.Com", ["General"]],
];

// ───────────────────────── question builders ─────────────────────────
type Diff = "EASY" | "MEDIUM" | "HARD";
type Q = Omit<Prisma.QuestionCreateManyInput, "jobRoleId"> & { subject: string };
const IDS = ["a", "b", "c", "d"];

function mcq(subject: string, stem: string, correct: string, wrong: string[], difficulty: Diff, topic: string, explanation?: string): Q {
  const opts = shuffle([correct, ...wrong.slice(0, 3)]);
  return {
    type: "SINGLE_CHOICE",
    stem,
    options: opts.map((text, i) => ({ id: IDS[i], text })),
    correctOptionIds: [IDS[opts.indexOf(correct)]],
    explanation: explanation ?? null,
    marks: 1,
    negativeMarks: difficulty === "HARD" ? 0.25 : 0,
    difficulty,
    topic,
    subject,
    tags: ["demo-scale"],
  };
}
const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, ""));
/** Three wrong answers close to the right one (never equal to it). */
const near = (n: number, d = 1) => [...new Set([n + d, n - d, n + 2 * d, n - 2 * d, n * 2, n + 3 * d].filter((x) => x > 0).map(num))].filter((x) => x !== num(n)).slice(0, 3);

/** Aptitude: each question is calculated, so the answer key is always right. */
function aptitude(i: number): Q {
  const kind = i % 6;
  const d: Diff = i % 10 < 4 ? "EASY" : i % 10 < 8 ? "MEDIUM" : "HARD";
  if (kind === 0) {
    const p = int(2, 40) * 50;
    const r = pick([5, 10, 12, 15, 20, 25]);
    const ans = (p * r) / 100;
    return mcq("Aptitude", `What is ${r}% of ${p}?`, String(ans), near(ans, Math.max(5, ans / 10)), d, "Percentages", `${r}/100 × ${p} = ${ans}`);
  }
  if (kind === 1) {
    const s = int(3, 18) * 5;
    const t = int(2, 6);
    const ans = s * t;
    return mcq("Aptitude", `A ${pick(["car", "bus", "train", "bike"])} moves at ${s} km/h for ${t} hours. How far does it travel (km)?`, String(ans), near(ans, s), d, "Speed and distance", `${s} × ${t} = ${ans} km`);
  }
  if (kind === 2) {
    const cost = int(4, 40) * 25;
    const pr = pick([10, 20, 25, 40]);
    const ans = cost + (cost * pr) / 100;
    return mcq("Aptitude", `An item costs ₹${cost}. It is sold at a ${pr}% profit. What is the selling price (₹)?`, num(ans), near(ans, cost / 10), d, "Profit and loss");
  }
  if (kind === 3) {
    const x = int(4, 12);
    const y = x * 2;
    const ans = (x * y) / (x + y);
    return mcq("Aptitude", `A can finish a job in ${x} days and B in ${y} days. Working together, how many days do they take?`, ans.toFixed(2).replace(/\.00$/, ""), near(Math.round(ans), 1), d, "Time and work", `xy/(x+y) = ${ans.toFixed(2)}`);
  }
  if (kind === 4) {
    const p = int(2, 20) * 1000;
    const r = pick([5, 8, 10, 12]);
    const t = int(1, 4);
    const ans = (p * r * t) / 100;
    return mcq("Aptitude", `Simple interest on ₹${p.toLocaleString("en-IN")} at ${r}% a year for ${t} year(s) is (₹):`, String(ans), near(ans, Math.max(50, ans / 5)), d, "Simple interest", `P×R×T/100 = ${ans}`);
  }
  const nums = Array.from({ length: 5 }, () => int(10, 99));
  const ans = nums.reduce((s, n) => s + n, 0) / nums.length;
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  return mcq("Aptitude", `What is the average of ${nums.join(", ")}?`, fmt(ans), [fmt(ans + 2), fmt(ans - 2), fmt(ans + 5)], d, "Averages", `Sum ${nums.reduce((s, n) => s + n, 0)} ÷ 5`);
}

/** Logical reasoning: number series and simple coding-decoding, also calculated. */
function reasoning(i: number): Q {
  const d: Diff = i % 10 < 3 ? "EASY" : i % 10 < 8 ? "MEDIUM" : "HARD";
  if (i % 3 === 0) {
    const a = int(1, 20);
    const step = int(2, 12);
    const s = Array.from({ length: 5 }, (_, k) => a + k * step);
    const ans = a + 5 * step;
    return mcq("Logical reasoning", `Find the next number: ${s.join(", ")}, ?`, String(ans), near(ans, step), d, "Number series", `Each term adds ${step}.`);
  }
  if (i % 3 === 1) {
    const a = int(1, 5);
    const m = int(2, 3);
    const s = Array.from({ length: 4 }, (_, k) => a * m ** k);
    const ans = a * m ** 4;
    return mcq("Logical reasoning", `Find the next number: ${s.join(", ")}, ?`, String(ans), near(ans, a * m), d, "Number series", `Each term is multiplied by ${m}.`);
  }
  const shift = int(1, 4);
  const word = pick(["CODE", "TEST", "DATA", "LOGIC", "TEAM", "PLAN", "GOAL", "CASE"]);
  const enc = (w: string, k: number) => [...w].map((c) => String.fromCharCode(((c.charCodeAt(0) - 65 + k) % 26) + 65)).join("");
  const other = pick(["WORK", "SKILL", "BOOK", "JOB", "MIND"]);
  return mcq("Logical reasoning", `If ${word} is written as ${enc(word, shift)}, how is ${other} written?`, enc(other, shift), [enc(other, shift + 1), enc(other, shift - 1 || 5), enc(other, shift + 2)], d, "Coding-decoding");
}

/** Role knowledge: scenario questions built from the role's term list (many unique combinations). */
function technical(role: (typeof ROLES)[number], i: number): Q {
  const pairs = role.pairs;
  const [term, meaning] = pairs[i % pairs.length];
  const others = shuffle(pairs.filter(([t]) => t !== term));
  const d: Diff = i % 10 < 3 ? "EASY" : i % 10 < 7 ? "MEDIUM" : "HARD";
  const company = COMPANIES[Math.floor(i / pairs.length) % COMPANIES.length];
  const situation = SITUATIONS[Math.floor(i / (pairs.length * COMPANIES.length)) % SITUATIONS.length];
  if (i % 3 === 0) {
    return mcq("Technical", `${company} is working on ${situation}. Which term means “${meaning}”?`, term, others.map(([t]) => t), d, term);
  }
  if (i % 3 === 1) {
    return mcq("Technical", `In ${role.area} work at ${company} (${situation}), what does “${term}” mean?`, meaning, others.map(([, m]) => m), d, term);
  }
  const wrong = others[0];
  const truthy = i % 2 === 0;
  return {
    type: "TRUE_FALSE",
    stem: `True or false: at ${company}, “${term}” ${truthy ? "means" : "is the same as"} ${truthy ? meaning : wrong[1]}.`,
    options: [
      { id: "t", text: "True" },
      { id: "f", text: "False" },
    ],
    correctOptionIds: [truthy ? "t" : "f"],
    marks: 1,
    negativeMarks: 0,
    difficulty: d,
    topic: term,
    subject: "Technical",
    tags: ["demo-scale"],
  };
}

/** Written answer with a rubric (5 marks). */
function written(role: (typeof ROLES)[number], i: number): Q {
  const [term] = role.pairs[i % role.pairs.length];
  const [t2] = role.pairs[(i + 3) % role.pairs.length];
  const company = COMPANIES[i % COMPANIES.length];
  return {
    type: "SUBJECTIVE",
    stem: `${company} asks you to explain “${term}” to a new teammate and how it relates to “${t2}”. Write your answer with one practical example.`,
    options: [],
    correctOptionIds: [],
    expectedAnswer: `Clear definition of ${term}, how it connects to ${t2}, and a realistic example from ${role.area}.`,
    rubric: [
      { criterion: "Correct definition", maxMarks: 2, description: `Explains ${term} accurately.` },
      { criterion: "Relationship", maxMarks: 1.5, description: `Connects it to ${t2}.` },
      { criterion: "Example", maxMarks: 1.5, description: "Gives a practical, relevant example." },
    ],
    marks: 5,
    negativeMarks: 0,
    minWords: 40,
    maxWords: 250,
    difficulty: i % 2 ? "MEDIUM" : "HARD",
    topic: term,
    subject: "Written answer",
    tags: ["demo-scale"],
  };
}

// ───────────────────────── seeding ─────────────────────────
async function clean() {
  const drives = await prisma.drive.findMany({ where: { code: { startsWith: DRIVE_PREFIX } }, select: { id: true } });
  const driveIds = drives.map((d) => d.id);
  const roles = await prisma.jobRole.findMany({ where: { name: { startsWith: ROLE_PREFIX } }, select: { id: true } });
  const roleIds = roles.map((r) => r.id);
  const a = await prisma.attempt.deleteMany({ where: { candidate: { driveId: { in: driveIds } } } });
  const c = await prisma.candidate.deleteMany({ where: { driveId: { in: driveIds } } });
  const d = await prisma.drive.deleteMany({ where: { id: { in: driveIds } } });
  // Papers from demo banks (and any attempts left on them)
  const papers = await prisma.assessment.findMany({ where: { OR: [{ jobRoleId: { in: roleIds } }, { title: { startsWith: ROLE_PREFIX } }] }, select: { id: true } });
  const paperIds = papers.map((p) => p.id);
  await prisma.driveRole.deleteMany({ where: { assessmentId: { in: paperIds } } });
  await prisma.drive.updateMany({ where: { assessmentId: { in: paperIds } }, data: { assessmentId: null } });
  await prisma.attempt.deleteMany({ where: { assessmentId: { in: paperIds } } });
  const p = await prisma.assessment.deleteMany({ where: { id: { in: paperIds } } });
  await prisma.sectionQuestion.deleteMany({ where: { question: { jobRoleId: { in: roleIds } } } });
  await prisma.attemptQuestion.deleteMany({ where: { question: { jobRoleId: { in: roleIds } } } });
  const q = await prisma.question.deleteMany({ where: { jobRoleId: { in: roleIds } } });
  const r = await prisma.jobRole.deleteMany({ where: { id: { in: roleIds } } });
  console.log(`✔ Removed demo data: ${r.count} role banks, ${q.count} questions, ${p.count} papers, ${d.count} drives, ${c.count} students, ${a.count} attempts.`);
}

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "1") {
    throw new Error("Refusing to seed demo data with NODE_ENV=production. Set ALLOW_DEMO_SEED=1 if you really mean it.");
  }
  if (OPT.clean) return clean();
  if (await prisma.jobRole.findFirst({ where: { name: { startsWith: ROLE_PREFIX } } })) {
    console.log("Demo data already exists. Run with --clean first to remove it, then seed again.");
    return;
  }
  const admin = await prisma.user.findFirst({ where: { role: "SYSTEM_ADMIN" }, select: { id: true } });
  const t0 = Date.now();
  console.log(`Seeding: ${OPT.roles} role banks × ${OPT.questions} questions, ${OPT.papers} papers each, ${OPT.drives} drives, ${OPT.candidates} students (no AI)…`);

  // 1) Role banks + questions
  const roleRows: { id: string; name: string; def: (typeof ROLES)[number] }[] = [];
  for (const def of ROLES.slice(0, OPT.roles)) {
    const role = await prisma.jobRole.create({ data: { name: `${ROLE_PREFIX}${def.name}`, description: `Demo bank (${def.area}).`, createdAt: new Date(Date.now() - int(1, 60) * 86400000) } });
    roleRows.push({ id: role.id, name: role.name, def });
    const n = OPT.questions;
    const counts = { apt: Math.round(n * 0.3), rea: Math.round(n * 0.2), wri: Math.max(1, Math.round(n * 0.05)) };
    const tech = Math.max(0, n - counts.apt - counts.rea - counts.wri);
    const qs: Q[] = [
      ...Array.from({ length: counts.apt }, (_, i) => aptitude(i)),
      ...Array.from({ length: counts.rea }, (_, i) => reasoning(i)),
      ...Array.from({ length: tech }, (_, i) => technical(def, i)),
      ...Array.from({ length: counts.wri }, (_, i) => written(def, i)),
    ];
    const now = Date.now();
    const rows: Prisma.QuestionCreateManyInput[] = qs.map((q, i) => {
      const roll = rnd();
      const status = roll < 0.9 ? "APPROVED" : roll < 0.96 ? "DRAFT" : roll < 0.98 ? "REJECTED" : "ARCHIVED";
      return {
        ...q,
        id: randomUUID(),
        jobRoleId: role.id,
        source: i % 3 === 0 ? "MANUAL" : "AI",
        status,
        approvedAt: status === "APPROVED" ? new Date(now) : null,
        approvedById: status === "APPROVED" ? admin?.id ?? null : null,
        createdById: admin?.id ?? null,
        createdAt: new Date(now - (qs.length - i) * 1000),
      };
    });
    for (const part of chunk(rows, 1000)) await prisma.question.createMany({ data: part });
    console.log(`  ✔ ${role.name}: ${rows.length} questions`);
  }

  // 2) Test papers (sections drawn from each bank's approved questions)
  const SECTIONS = [
    { title: "Aptitude", subject: "Aptitude", perStudent: 10, pool: 60, marks: 1 },
    { title: "Logical reasoning", subject: "Logical reasoning", perStudent: 5, pool: 40, marks: 1 },
    { title: "Technical", subject: "Technical", perStudent: 15, pool: 90, marks: 1 },
    { title: "Written answer", subject: "Written answer", perStudent: 1, pool: 10, marks: 5 },
  ];
  const published: { id: string; roleName: string; title: string; sections: { id: string; title: string; count: number; marks: number }[]; total: number }[] = [];
  if (OPT.papers > 0) {
    for (const r of roleRows) {
      const approved = await prisma.question.findMany({ where: { jobRoleId: r.id, status: "APPROVED" }, select: { id: true, subject: true, type: true }, orderBy: { createdAt: "desc" } });
      for (let k = 1; k <= OPT.papers; k++) {
        const isPublished = k < OPT.papers || OPT.papers === 1;
        const paper = await prisma.assessment.create({
          data: {
            title: `${ROLE_PREFIX}${r.def.name} — Campus Round ${k}`,
            jobRoleId: r.id,
            durationMinutes: pick([30, 45, 60]),
            passPercentage: 60,
            conditionalPercentage: 50,
            status: "DRAFT",
            createdById: admin?.id ?? null,
          },
        });
        const secs: { id: string; title: string; count: number; marks: number; pool: string[] }[] = [];
        for (const [order, s] of SECTIONS.entries()) {
          const ids = shuffle(approved.filter((q) => q.subject === s.subject)).slice(0, s.pool).map((q) => q.id);
          if (ids.length === 0) continue;
          const count = Math.min(s.perStudent, ids.length);
          const sec = await prisma.section.create({ data: { assessmentId: paper.id, title: s.title, order, questionCount: count, weightage: 1, minPercentage: s.subject === "Technical" ? 35 : null } });
          await prisma.sectionQuestion.createMany({ data: ids.map((questionId) => ({ sectionId: sec.id, questionId })), skipDuplicates: true });
          secs.push({ id: sec.id, title: s.title, count, marks: s.marks, pool: ids });
        }
        const totalQuestions = secs.reduce((a, s) => a + s.count, 0);
        const totalMarks = secs.reduce((a, s) => a + s.count * s.marks, 0);
        if (isPublished && secs.length) {
          const types = [...new Set(approved.filter((q) => secs.some((s) => s.pool.includes(q.id))).map((q) => q.type))];
          await prisma.assessment.update({
            where: { id: paper.id },
            data: {
              status: "PUBLISHED",
              publishedAt: new Date(),
              publishedSnapshot: {
                version: 1,
                totalMarks,
                totalQuestions,
                questionTypes: types,
                sections: secs.map((s) => ({ id: s.id, title: s.title, questionCount: s.count, weightage: 1, minPercentage: s.title === "Technical" ? 35 : null, difficultyMix: null, poolQuestionIds: s.pool })),
                publishedById: admin?.id ?? null,
                publishedAt: new Date().toISOString(),
              },
            },
          });
          published.push({ id: paper.id, roleName: r.def.name, title: paper.title, sections: secs.map(({ id, title, count, marks }) => ({ id, title, count, marks })), total: totalMarks });
        }
      }
    }
    console.log(`  ✔ Test papers: ${roleRows.length * OPT.papers} (${published.length} published)`);
  }

  // 3) Drives with job roles
  const driveRows: { id: string; roles: { id: string; paper: (typeof published)[number] }[]; colleges: string[] }[] = [];
  if (OPT.drives > 0 && published.length) {
    const byRole = new Map<string, (typeof published)[number]>();
    for (const p of published) if (!byRole.has(p.roleName)) byRole.set(p.roleName, p);
    const rolePapers = [...byRole.values()];
    for (let i = 0; i < OPT.drives; i++) {
      const colleges = shuffle(COLLEGES).slice(0, int(1, 4));
      const status = i < Math.ceil(OPT.drives * 0.6) ? "OPEN" : i < Math.ceil(OPT.drives * 0.85) ? "CLOSED" : "DRAFT";
      const year = 2026 + (i % 2);
      const drive = await prisma.drive.create({
        data: {
          code: `${DRIVE_PREFIX}${i + 1}`,
          name: `${colleges[0]} Campus Drive ${year}${i >= COLLEGES.length ? ` #${i + 1}` : ""}`,
          description: `<p>On-campus hiring for the <strong>${year} batch</strong>. Demo drive created by the scale seed.</p>`,
          colleges,
          eligibleCourses: ["B.Tech", "BCA", "MCA", "MBA"],
          graduationYears: [year - 1, year],
          status,
          startsAt: new Date(Date.now() - int(5, 40) * 86400000),
          endsAt: status === "CLOSED" ? new Date(Date.now() - int(1, 10) * 86400000) : new Date(Date.now() + int(5, 40) * 86400000),
          createdById: admin?.id ?? null,
          createdAt: new Date(Date.now() - (OPT.drives - i) * 3600000),
        },
      });
      const picks = shuffle(rolePapers).slice(0, Math.min(rolePapers.length, int(2, 4)));
      const roles: { id: string; paper: (typeof published)[number] }[] = [];
      for (const [order, p] of picks.entries()) {
        const dr = await prisma.driveRole.create({ data: { driveId: drive.id, title: p.roleName, assessmentId: p.id, order } });
        roles.push({ id: dr.id, paper: p });
      }
      driveRows.push({ id: drive.id, roles, colleges });
    }
    console.log(`  ✔ Drives: ${driveRows.length}`);
  }

  // 4) Students + results (evaluated attempts with section scores; no AI evaluation)
  if (OPT.candidates > 0 && driveRows.length) {
    const weights = driveRows.map((_, i) => 1 / (i + 1.5)); // a few big drives, many small ones
    const wsum = weights.reduce((a, b) => a + b, 0);
    const perDrive = weights.map((w) => Math.floor((w / wsum) * OPT.candidates));
    perDrive[0] += OPT.candidates - perDrive.reduce((a, b) => a + b, 0);
    let seq = 0;
    let made = 0;
    for (const [di, dr] of driveRows.entries()) {
      const cands: Prisma.CandidateCreateManyInput[] = [];
      const atts: Prisma.AttemptCreateManyInput[] = [];
      for (let k = 0; k < perDrive[di]; k++) {
        seq++;
        const role = pick(dr.roles);
        const [course, specs] = pick(COURSES);
        const first = pick(FIRST);
        const last = pick(LAST);
        const id = randomUUID();
        const created = new Date(Date.now() - int(0, 30 * 24 * 60) * 60000);
        cands.push({
          id,
          driveId: dr.id,
          candidateCode: `${CODE_PREFIX}${seq.toString(36).toUpperCase().padStart(6, "0")}`,
          roleId: role.id,
          rollNumber: `22${String(di + 1).padStart(2, "0")}${String(k + 1).padStart(5, "0")}`,
          fullName: `${first} ${last}`,
          email: `${first}.${last}.${seq}@demo-students.test`.toLowerCase(),
          mobile: `9${String(100000000 + seq).slice(-9)}`,
          college: pick(dr.colleges),
          course,
          specialization: pick(specs),
          graduationYear: pick([2025, 2026, 2027]),
          experienceYears: rnd() < 0.85 ? 0 : int(1, 4),
          consentAt: created,
          createdAt: created,
        });
        const roll = rnd();
        // No IN_PROGRESS rows: the worker would auto-submit them on expiry and try to score answers that don't exist.
        const state = roll < 0.15 ? "REGISTERED" : roll < 0.2 ? "SUBMITTED" : "EVALUATED";
        const p = role.paper;
        const base: Prisma.AttemptCreateManyInput = {
          id: randomUUID(),
          candidateId: id,
          assessmentId: p.id,
          assessmentVersion: 1,
          state,
          sessionNonce: randomUUID(),
          createdAt: created,
        };
        if (state === "REGISTERED") {
          atts.push(base);
          continue;
        }
        const started = new Date(created.getTime() + int(5, 600) * 60000);
        const took = int(12, 55) * 60 + int(0, 59);
        const submitted = new Date(started.getTime() + took * 1000);
                const reason: "CANDIDATE" | "TIMER_SERVER" | "TAB_SWITCH" = rnd() < 0.9 ? "CANDIDATE" : rnd() < 0.5 ? "TIMER_SERVER" : "TAB_SWITCH";
        const done: Prisma.AttemptCreateManyInput = {
          ...base,
          instructionsAckAt: started,
          startedAt: started,
          expiresAt: new Date(started.getTime() + 60 * 60000),
          submittedAt: submitted,
          timeTakenSec: took,
          submitReason: reason,
          tabSwitchCount: rnd() < 0.85 ? 0 : int(1, 3),
        };
        if (state === "SUBMITTED") {
          atts.push(done);
          continue;
        }
        // Skill level per student, then section scores around it
        const skill = Math.min(0.98, Math.max(0.15, 0.58 + (rnd() + rnd() + rnd() - 1.5) * 0.35));
        const sectionScores = p.sections.map((s) => {
          const max = s.count * s.marks;
          const obtained = Math.round(Math.min(max, Math.max(0, max * (skill + (rnd() - 0.5) * 0.25))) * 4) / 4;
          const percentage = max ? Math.round((obtained / max) * 10000) / 100 : 0;
          const minPercentage = s.title === "Technical" ? 35 : null;
          return { sectionId: s.id, title: s.title, obtained, max, percentage, weightage: 1, minPercentage, passed: minPercentage == null || percentage >= minPercentage };
        });
        const total = sectionScores.reduce((a, s) => a + s.obtained, 0);
        const pct = p.total ? Math.round((total / p.total) * 10000) / 100 : 0;
        const allPassed = sectionScores.every((s) => s.passed);
        const recommendation = !allPassed ? "NOT_QUALIFIED" : pct >= 60 ? "QUALIFIED" : pct >= 50 ? "CONDITIONALLY_SELECTED" : "NOT_QUALIFIED";
        const decided = rnd() < 0.35;
        atts.push({
          ...done,
          objectiveScore: total - (sectionScores.find((s) => s.title === "Written answer")?.obtained ?? 0),
          subjectiveScore: sectionScores.find((s) => s.title === "Written answer")?.obtained ?? 0,
          totalScore: total,
          maxScore: p.total,
          percentage: pct,
          weightedPercentage: pct,
          sectionScores,
          recommendation,
          evaluatedAt: new Date(submitted.getTime() + 60000),
          hrDecision: decided ? (recommendation === "QUALIFIED" ? "SELECTED" : recommendation === "CONDITIONALLY_SELECTED" ? "ON_HOLD" : "REJECTED") : "UNDECIDED",
          hrDecisionAt: decided ? new Date(submitted.getTime() + 86400000) : null,
          hrDecisionBy: decided ? admin?.id ?? null : null,
        });
      }
      for (const part of chunk(cands, 1000)) await prisma.candidate.createMany({ data: part });
      for (const part of chunk(atts, 1000)) await prisma.attempt.createMany({ data: part });
      made += cands.length;
      if (cands.length) console.log(`  ✔ Drive ${di + 1}/${driveRows.length}: ${cands.length} students (total ${made})`);
    }
  }

  console.log(`Done in ${((Date.now() - t0) / 1000).toFixed(1)}s. Remove it any time with: npm run db:seed:scale -- --clean`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
