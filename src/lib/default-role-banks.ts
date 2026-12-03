// Standard role banks: 4 job roles with ready-made (non-AI) questions.
// Seeded ONCE per database when the app starts (see seedDefaultRoleBanksOnce), then the
// roles are attached to the demo drive if it has none. After that, admins own the data:
// deleting or editing a role/question here or in the console is never undone by a restart.
import { prisma } from "./db";
import { addJobRolesToDrive } from "./role-setup";

const MARKER_KEY = "seed.defaultRoleBanks.v1";
const DEMO_DRIVE_CODE = "demo-drive";

type D = "EASY" | "MEDIUM" | "HARD";
// [difficulty, subject, topic, question, options, correct index(es) — array = multiple correct]
type M = [D, string, string, string, string[], number | number[]];
type S = { subject: string; topic: string; stem: string; expected: string; rubric: [string, number][]; difficulty?: D };

const APTITUDE: M[] = [
  ["EASY", "Aptitude", "Percentages", "A product costs ₹800. After a 15% discount, what is the selling price?", ["₹640", "₹680", "₹700", "₹720"], 1],
  ["EASY", "Aptitude", "Ratios", "The ratio of boys to girls in a class is 3:2. If there are 40 students, how many are girls?", ["12", "16", "18", "24"], 1],
  ["MEDIUM", "Aptitude", "Time and work", "A can finish a job in 12 days and B in 6 days. Working together, how many days will they take?", ["3", "4", "6", "9"], 1],
  ["MEDIUM", "Aptitude", "Speed and distance", "A train 200 m long crosses a pole in 10 seconds. What is its speed in km/h?", ["60", "72", "80", "90"], 1],
  ["MEDIUM", "Aptitude", "Profit and loss", "An item bought for ₹500 is sold for ₹600. What is the profit percentage?", ["10%", "16.67%", "20%", "25%"], 2],
  ["EASY", "Reasoning", "Number series", "Find the next number: 2, 6, 12, 20, 30, ?", ["40", "42", "44", "36"], 1],
  ["MEDIUM", "Reasoning", "Coding-decoding", "If CAT is written as DBU, how is DOG written?", ["EPH", "EPG", "FPH", "DPH"], 0],
  ["HARD", "Aptitude", "Averages", "The average of 5 numbers is 20. If one number is removed, the average becomes 18. What number was removed?", ["22", "25", "28", "30"], 2],
];

const BANK: Record<string, { mcq: M[]; subjective: S[] }> = {
  "Full-stack Developer": {
    mcq: [
      ["EASY", "Programming", "JavaScript", "What does `typeof null` return in JavaScript?", ["\"null\"", "\"object\"", "\"undefined\"", "\"number\""], 1],
      ["EASY", "Programming", "JavaScript", "Which keyword declares a block-scoped variable that cannot be reassigned?", ["var", "let", "const", "static"], 2],
      ["MEDIUM", "Programming", "JavaScript", "What is the output of `console.log(0.1 + 0.2 === 0.3)`?", ["true", "false", "undefined", "TypeError"], 1],
      ["MEDIUM", "Programming", "JavaScript", "Which of these are falsy values in JavaScript? (Select all that apply)", ["0", "\"\" (empty string)", "\"false\" (string)", "NaN"], [0, 1, 3]],
      ["MEDIUM", "Programming", "TypeScript", "In TypeScript, which type should you prefer over `any` for a value whose type is not yet known, forcing a check before use?", ["never", "unknown", "object", "void"], 1],
      ["EASY", "Frontend", "React", "In React, which hook is used to hold state inside a function component?", ["useEffect", "useState", "useMemo", "useRef"], 1],
      ["MEDIUM", "Frontend", "React", "Why does React need a `key` prop on items rendered in a list?", ["To style each item", "To identify items between renders so it can update them efficiently", "To make items clickable", "To sort the list"], 1],
      ["MEDIUM", "Frontend", "React", "A `useEffect` with an empty dependency array `[]` runs…", ["On every render", "Only once after the first render (and cleanup on unmount)", "Never", "Only when props change"], 1],
      ["MEDIUM", "Frontend", "Next.js", "In the Next.js App Router, components are ____ by default.", ["Client components", "Server components", "Static HTML only", "Web workers"], 1],
      ["EASY", "Frontend", "CSS", "Which CSS layout is one-dimensional (a single row or a single column)?", ["Grid", "Flexbox", "Float", "Table"], 1],
      ["EASY", "Backend", "HTTP", "Which HTTP status code means a resource was successfully created?", ["200", "201", "204", "302"], 1],
      ["MEDIUM", "Backend", "REST APIs", "Which HTTP methods are idempotent? (Select all that apply)", ["GET", "POST", "PUT", "DELETE"], [0, 2, 3]],
      ["MEDIUM", "Backend", "Node.js", "Node.js handles many concurrent connections mainly because of its…", ["Multi-threaded request handling", "Non-blocking, event-driven I/O", "Built-in database", "Compiled machine code"], 1],
      ["MEDIUM", "Backend", "Express", "In Express, what does calling `next()` inside a middleware do?", ["Ends the response", "Passes control to the next middleware/route handler", "Restarts the server", "Skips all remaining routes"], 1],
      ["EASY", "Databases", "SQL", "Which SQL clause filters rows AFTER grouping?", ["WHERE", "HAVING", "ORDER BY", "LIMIT"], 1],
      ["MEDIUM", "Databases", "SQL", "Which JOIN returns only rows that have matching values in both tables?", ["LEFT JOIN", "RIGHT JOIN", "INNER JOIN", "FULL OUTER JOIN"], 2],
      ["HARD", "Databases", "PostgreSQL", "What is the main trade-off of adding an index to a table column?", ["Faster reads, slower writes and more storage", "Faster writes, slower reads", "No trade-off", "It removes duplicate rows"], 0],
      ["MEDIUM", "Computer Science", "Complexity", "What is the time complexity of binary search on a sorted array of n elements?", ["O(n)", "O(log n)", "O(n log n)", "O(1)"], 1],
      ["HARD", "Computer Science", "Data structures", "Which data structure gives average O(1) lookup by key?", ["Linked list", "Binary search tree", "Hash table", "Stack"], 2],
      ["MEDIUM", "Web", "Security", "Storing a session token in an `HttpOnly` cookie mainly protects against…", ["SQL injection", "Token theft through XSS (JavaScript cannot read it)", "DDoS attacks", "Slow page loads"], 1],
    ],
    subjective: [
      {
        subject: "Practical",
        topic: "System design",
        stem: "Describe how you would build a simple 'To-do list' web app end to end: frontend, API endpoints, database table(s) and how you would deploy it.",
        expected:
          "Frontend: React/Next.js page with a list, add form, toggle and delete. API: REST endpoints GET /todos, POST /todos, PATCH /todos/:id, DELETE /todos/:id with validation and proper status codes. Database: table todos(id, title, done, created_at, user_id) in PostgreSQL with an index on user_id. Auth if multi-user. Deploy: build, environment variables, host app (e.g. VPS/Vercel) and managed Postgres, HTTPS.",
        rubric: [["Sensible frontend structure", 1], ["Correct REST endpoints / methods", 2], ["Reasonable database design", 1], ["Deployment / environment awareness", 1]],
      },
      {
        subject: "Programming",
        topic: "Debugging",
        stem: "An API that used to respond in 100 ms now takes 5 seconds. Explain step by step how you would find and fix the cause.",
        expected:
          "Reproduce and measure; check logs and monitoring; isolate layers (network, app, DB); profile the request; look at slow DB queries (EXPLAIN, missing index, N+1 queries); check recent deployments/changes; external API latency; resource usage (CPU, memory, connection pool). Fix the root cause (add index, batch queries, cache), then verify with metrics and add monitoring/alerts.",
        rubric: [["Measures/reproduces before changing code", 1], ["Isolates layers and uses logs/profiling", 2], ["Identifies realistic causes (DB, N+1, external calls)", 1], ["Verifies fix and prevents recurrence", 1]],
      },
    ],
  },

  "Sales Executive": {
    mcq: [
      ["EASY", "Sales", "Sales process", "What is the usual FIRST stage of the sales process?", ["Closing", "Prospecting", "Negotiation", "Follow-up"], 1],
      ["EASY", "Sales", "Lead qualification", "In lead qualification, the 'BANT' framework stands for…", ["Budget, Authority, Need, Timeline", "Brand, Audience, Network, Target", "Buy, Ask, Negotiate, Track", "Business, Area, Name, Title"], 0],
      ["MEDIUM", "Sales", "Lead qualification", "A 'warm lead' is best described as…", ["Someone who has never heard of you", "Someone who has shown interest or engaged with you before", "An existing customer", "A competitor"], 1],
      ["MEDIUM", "Sales", "Objection handling", "A prospect says, 'Your price is too high.' What is the best first response?", ["Immediately offer a big discount", "Ask questions to understand what they are comparing and what value they need", "End the call", "Criticise competitors"], 1],
      ["MEDIUM", "Sales", "Objection handling", "The 'Feel, Felt, Found' technique is used for…", ["Closing", "Handling objections with empathy", "Prospecting", "Writing proposals"], 1],
      ["MEDIUM", "Sales", "Negotiation", "BATNA in negotiation means…", ["Best Alternative To a Negotiated Agreement", "Basic Agreement Terms And Notes", "Buyer's Annual Target", "Best Available Trade Network"], 0],
      ["EASY", "Sales", "Selling skills", "Which questions encourage a customer to talk more about their needs?", ["Closed questions", "Open-ended questions", "Leading questions", "Yes/No questions"], 1],
      ["MEDIUM", "Sales", "Selling skills", "Upselling means…", ["Selling a related extra product", "Encouraging the customer to buy a higher-value version", "Selling to a new customer", "Reducing the price"], 1],
      ["MEDIUM", "Sales", "Selling skills", "Cross-selling means…", ["Selling a complementary product along with the main purchase", "Selling in another city", "Selling a costlier version", "Selling to competitors"], 0],
      ["EASY", "Sales", "Closing", "An 'assumptive close' is when the salesperson…", ["Asks if the customer wants to think more", "Acts as if the customer has decided and moves to next steps", "Offers a final discount", "Sends a brochure"], 1],
      ["EASY", "Tools", "CRM", "A CRM system is mainly used to…", ["Design logos", "Track customers, leads, interactions and the sales pipeline", "Manage payroll", "Write code"], 1],
      ["MEDIUM", "Tools", "CRM", "Pipeline 'conversion rate' from lead to customer is calculated as…", ["Customers won ÷ total leads × 100", "Total leads ÷ customers won", "Revenue ÷ leads", "Calls made ÷ meetings"], 0],
      ["MEDIUM", "Tools", "Follow-up", "After a good first meeting, when should you ideally send a follow-up?", ["After a month", "Within 24 hours, with a summary and next steps", "Only if the client calls", "Never — wait for them"], 1],
      ["EASY", "Communication", "Business communication", "Which is the most professional email subject line for a follow-up?", ["hi", "Follow-up: Proposal for ABC Pvt Ltd – meeting on 5 Dec", "URGENT!!! reply", "(no subject)"], 1],
      ["MEDIUM", "Communication", "Active listening", "Active listening includes… (Select all that apply)", ["Paraphrasing what the customer said", "Interrupting to pitch quickly", "Asking clarifying questions", "Noting key points"], [0, 2, 3]],
      ["EASY", "Aptitude", "Sales math", "Your monthly target is ₹5,00,000 and you have achieved ₹4,00,000. What % of target is achieved?", ["75%", "80%", "85%", "90%"], 1],
      ["MEDIUM", "Aptitude", "Sales math", "You earn 5% commission on sales. If you sell ₹3,60,000 this month, what is your commission?", ["₹15,000", "₹18,000", "₹20,000", "₹36,000"], 1],
      ["HARD", "Aptitude", "Sales math", "A product's list price is ₹1,000. A 10% discount is given, then another 10% on the discounted price. Final price?", ["₹800", "₹810", "₹820", "₹900"], 1],
      ["MEDIUM", "Situational", "Customer handling", "A customer is angry about a late delivery. What should you do first?", ["Blame the logistics team", "Listen, acknowledge the issue and apologise, then give a clear solution/timeline", "Transfer the call immediately", "Offer a refund without asking"], 1],
      ["HARD", "Situational", "Ethics", "To close a deal faster, your manager suggests promising a feature the product doesn't have. Best action?", ["Promise it; deal first", "Be honest about current features and offer alternatives or a roadmap only if confirmed", "Ignore the customer's question", "Ask the customer to sign quickly"], 1],
    ],
    subjective: [
      {
        subject: "Practical",
        topic: "Pitching",
        stem: "Write a short pitch (5–8 lines) to a prospect who says: 'Your price is higher than your competitor's.'",
        expected:
          "Acknowledges the concern; asks/clarifies what they are comparing; highlights value differentiators (quality, service, support, ROI, total cost of ownership); uses proof (case study/testimonial); offers a next step (demo/trial/meeting) without immediately cutting the price.",
        rubric: [["Acknowledges the objection with empathy", 1], ["Explains value / differentiators", 2], ["Uses proof or ROI", 1], ["Clear call to action", 1]],
      },
      {
        subject: "Sales",
        topic: "Planning",
        stem: "You have a monthly target of 20 closed deals and your lead-to-deal conversion rate is 10%. Explain how you would plan your month.",
        expected:
          "Works backwards: 20 deals ÷ 10% = ~200 qualified leads needed (~10 per working day). Plans daily calls/meetings, lead sources (referrals, cold calls, LinkedIn, events), CRM tracking, follow-up cadence, weekly review of pipeline and improving conversion (better qualification, demos).",
        rubric: [["Correct maths (≈200 leads)", 2], ["Daily/weekly activity plan", 1], ["Lead sources and CRM tracking", 1], ["Review and improvement", 1]],
      },
    ],
  },

  "HR Executive": {
    mcq: [
      ["EASY", "Recruitment", "Recruitment process", "What is usually the first step in the recruitment process?", ["Onboarding", "Identifying the vacancy and preparing the job description", "Salary negotiation", "Exit interview"], 1],
      ["EASY", "Recruitment", "Sourcing", "Which of these is an internal source of recruitment?", ["Job portals", "Employee promotion/transfer", "Campus placement", "Recruitment agency"], 1],
      ["MEDIUM", "Recruitment", "Interviewing", "A structured interview means…", ["Each candidate is asked a different random set of questions", "All candidates are asked the same pre-planned questions and rated on the same criteria", "The interview has no questions", "Only HR attends"], 1],
      ["MEDIUM", "Recruitment", "Interviewing", "The STAR method in behavioural interviews stands for…", ["Situation, Task, Action, Result", "Skill, Talent, Ability, Rating", "Start, Test, Assess, Recruit", "Strength, Tone, Attitude, Response"], 0],
      ["EASY", "Recruitment", "Onboarding", "Which activity is part of employee onboarding?", ["Exit interview", "Induction and orientation", "Full and final settlement", "Performance improvement plan"], 1],
      ["MEDIUM", "Compliance", "Provident Fund", "Under the EPF scheme, the standard employee contribution is ___ of basic wages + DA.", ["8.33%", "10%", "12%", "15%"], 2],
      ["MEDIUM", "Compliance", "ESI", "ESI (Employees' State Insurance) mainly provides…", ["Retirement pension only", "Medical and cash benefits for sickness, maternity and injury", "Housing loans", "Tax rebates"], 1],
      ["MEDIUM", "Compliance", "Gratuity", "Under the Payment of Gratuity Act, an employee generally becomes eligible after continuous service of…", ["1 year", "3 years", "5 years", "10 years"], 2],
      ["HARD", "Compliance", "Gratuity", "Gratuity formula (covered establishments) is: last drawn salary × 15 × years of service ÷ ?", ["12", "26", "30", "365"], 1],
      ["EASY", "Compliance", "Leave", "Which leave is meant for a planned personal holiday/vacation?", ["Sick leave", "Earned/privilege leave", "Maternity leave", "Loss of pay"], 1],
      ["EASY", "Payroll", "Salary structure", "CTC stands for…", ["Cost To Company", "Current Taxable Cash", "Company Total Credit", "Cash Transfer Charge"], 0],
      ["MEDIUM", "Payroll", "Salary structure", "Net salary (take-home) is…", ["Gross salary + bonus", "Gross salary − deductions (PF, tax, etc.)", "CTC + allowances", "Basic salary only"], 1],
      ["MEDIUM", "Payroll", "Deductions", "Which of these are typical deductions from an employee's salary? (Select all that apply)", ["Employee PF contribution", "Professional tax", "TDS (income tax)", "House rent allowance"], [0, 1, 2]],
      ["MEDIUM", "Employee relations", "Grievance handling", "An employee reports a grievance about their manager. The HR executive should first…", ["Tell the manager immediately and publicly", "Listen, document it confidentially and follow the grievance procedure", "Ignore it", "Ask the employee to resign"], 1],
      ["MEDIUM", "Employee relations", "Engagement", "Which metric shows how many employees leave an organisation over a period?", ["Absenteeism rate", "Attrition/turnover rate", "Offer-acceptance rate", "Time to hire"], 1],
      ["EASY", "Employee relations", "Policies", "POSH in Indian workplaces refers to…", ["Prevention of Sexual Harassment", "Policy on Salary and Hours", "Payroll Operations and Statutory Holidays", "Performance of Staff and HR"], 0],
      ["HARD", "Employee relations", "POSH", "Under the POSH Act, an organisation with 10 or more employees must constitute…", ["A Works Committee", "An Internal Committee (IC)", "A Canteen Committee", "A Safety Committee"], 1],
      ["EASY", "Tools", "MS Excel", "Which Excel function finds a value in the first column of a range and returns a value from another column of the same row?", ["SUMIF", "VLOOKUP", "COUNT", "CONCAT"], 1],
      ["MEDIUM", "Tools", "MS Excel", "Which Excel feature quickly summarises headcount by department from a large employee list?", ["Pivot table", "Spell check", "Freeze panes", "Word wrap"], 0],
      ["HARD", "Situational", "Confidentiality", "A colleague asks you for another employee's salary details 'just out of curiosity'. You should…", ["Share it since they are a colleague", "Politely refuse — salary data is confidential", "Share only the range", "Post it in the team group"], 1],
    ],
    subjective: [
      {
        subject: "Practical",
        topic: "Offer drop-out",
        stem: "A selected candidate declines the offer on the joining day. Explain what you would do immediately and how you would reduce such drop-outs in future.",
        expected:
          "Immediate: talk to the candidate to understand the reason, try to resolve if possible, inform hiring manager, activate backup candidates/pipeline. Future: keep candidates engaged between offer and joining (regular contact, pre-onboarding), clear communication of role/CTC, faster offer process, maintain shortlisted backups, track reasons for drop-outs.",
        rubric: [["Understands the reason / communicates with candidate", 1], ["Informs stakeholders and uses backup pipeline", 2], ["Preventive steps for the future", 2]],
      },
      {
        subject: "Recruitment",
        topic: "Campus hiring",
        stem: "List the steps you would follow to plan and run a campus recruitment drive for 50 freshers.",
        expected:
          "Requirement and JD finalisation; selection of colleges; coordination with placement cells; pre-placement talk; online assessment; group discussion/technical and HR interviews; result declaration; offer letters; document verification; joining and onboarding plan; candidate engagement till joining; tracking metrics (offer acceptance, cost per hire).",
        rubric: [["Planning: requirement, colleges, schedule", 1], ["Selection stages in a logical order", 2], ["Offers, documentation and onboarding", 1], ["Engagement / metrics", 1]],
      },
    ],
  },

  "QA Engineer": {
    mcq: [
      ["EASY", "Testing", "Fundamentals", "The main purpose of software testing is to…", ["Prove there are no bugs", "Find defects and give confidence about quality", "Write the code", "Deploy the application"], 1],
      ["EASY", "Testing", "Test levels", "Testing individual functions or modules in isolation is called…", ["System testing", "Unit testing", "Acceptance testing", "Regression testing"], 1],
      ["MEDIUM", "Testing", "Test types", "Re-running existing tests after a code change to make sure nothing else broke is called…", ["Smoke testing", "Regression testing", "Exploratory testing", "Load testing"], 1],
      ["MEDIUM", "Testing", "Test types", "A quick, shallow test of the main features of a new build to decide whether it is stable enough for further testing is…", ["Smoke testing", "Soak testing", "Usability testing", "Security testing"], 0],
      ["MEDIUM", "Testing", "Test types", "Which of these are non-functional testing types? (Select all that apply)", ["Performance testing", "Login functionality testing", "Usability testing", "Security testing"], [0, 2, 3]],
      ["EASY", "Testing", "Black-box testing", "Black-box testing is based on…", ["Internal code structure", "Requirements/specifications without looking at the code", "Database design", "Developer's comments"], 1],
      ["MEDIUM", "Testing", "Test design", "An input field accepts ages 18 to 60. Using boundary value analysis, which set is best?", ["20, 30, 40", "17, 18, 60, 61", "0, 100", "18 only"], 1],
      ["MEDIUM", "Testing", "Test design", "Equivalence partitioning means…", ["Testing every possible input", "Dividing inputs into groups expected to behave the same and testing one from each", "Testing only invalid data", "Pairing testers"], 1],
      ["HARD", "Testing", "Test design", "Which technique is best for testing combinations of business rules/conditions?", ["Decision table testing", "Smoke testing", "Monkey testing", "Ad-hoc testing"], 0],
      ["EASY", "Testing", "Defects", "'Severity' of a defect describes…", ["How soon it must be fixed", "How much impact the defect has on the system/functionality", "Who reported it", "How many testers found it"], 1],
      ["MEDIUM", "Testing", "Defects", "Which is the correct typical order in a defect life cycle?", ["New → Assigned → Fixed → Retest → Closed", "Closed → New → Fixed", "Fixed → New → Assigned", "Retest → New → Closed"], 0],
      ["EASY", "Testing", "Bug reporting", "Which detail is MOST important in a bug report?", ["Tester's opinion of the developer", "Clear steps to reproduce, expected vs actual result", "Number of emojis", "Font used"], 1],
      ["MEDIUM", "Automation", "Selenium", "In Selenium WebDriver, which locator is generally the most reliable when available?", ["Absolute XPath", "Unique ID", "Link text of a long paragraph", "Tag name"], 1],
      ["MEDIUM", "Automation", "Waits", "Why are explicit waits preferred over fixed `sleep()` in UI automation?", ["They make tests slower", "They wait only until a condition is met, making tests faster and less flaky", "They skip failing steps", "They are required by law"], 1],
      ["HARD", "Automation", "Framework", "The Page Object Model (POM) pattern helps to…", ["Store test data in images", "Keep page locators/actions in classes so tests are reusable and easier to maintain", "Run tests without a browser", "Generate bug reports automatically"], 1],
      ["EASY", "API", "HTTP status codes", "Which status code means 'Not Found'?", ["200", "401", "404", "500"], 2],
      ["MEDIUM", "API", "HTTP status codes", "A request with a missing/invalid auth token should usually return…", ["200 OK", "401 Unauthorized", "201 Created", "301 Moved Permanently"], 1],
      ["MEDIUM", "API", "Postman", "In Postman, assertions on a response (e.g. status code is 200) are written in the…", ["Pre-request Script", "Tests (post-response) script", "Headers tab", "Cookies tab"], 1],
      ["EASY", "Databases", "SQL", "Which SQL query counts the rows in a table named `users`?", ["SELECT COUNT(*) FROM users;", "COUNT users;", "SELECT users COUNT;", "GET COUNT FROM users;"], 0],
      ["MEDIUM", "Process", "Agile", "In Scrum, a fixed time-box (usually 1–4 weeks) in which work is completed is called a…", ["Backlog", "Sprint", "Epic", "Release train"], 1],
    ],
    subjective: [
      {
        subject: "Practical",
        topic: "Test case writing",
        stem: "Write at least 6 test cases (positive and negative) for a login page with email, password and a 'Login' button.",
        expected:
          "Valid email + valid password logs in; invalid password shows error; unregistered email shows error; empty fields show validation; invalid email format; password masked; case sensitivity; lockout after N failed attempts; SQL injection/XSS input handled; 'remember me'/forgot password links; session created and redirect; response time.",
        rubric: [["Positive scenarios covered", 1], ["Negative / validation scenarios", 2], ["Security or edge cases", 1], ["Clear expected results", 1]],
      },
      {
        subject: "Testing",
        topic: "Bug reporting",
        stem: "You found that the 'Place order' button submits the order twice when double-clicked. Write a complete bug report for it.",
        expected:
          "Title; environment (browser/OS/build); preconditions (logged in, items in cart); steps to reproduce (go to checkout, double-click Place order); expected result (one order); actual result (two orders and two payments); severity (high – financial impact) and priority (high); evidence (screenshot/video/order IDs); possible notes (button not disabled after first click).",
        rubric: [["Clear title and environment", 1], ["Exact steps to reproduce", 2], ["Expected vs actual result", 1], ["Severity/priority and evidence", 1]],
      },
    ],
  },
};

const ROLE_DESCRIPTIONS: Record<string, string> = {
  "Full-stack Developer":
    "Fresher / junior full-stack engineer. JavaScript & TypeScript, React / Next.js, Node.js & REST APIs, SQL (PostgreSQL), Git, data structures & algorithms, web fundamentals (HTTP, security basics).",
  "Sales Executive":
    "Entry-level B2B/B2C sales executive. Prospecting, lead qualification, objection handling, negotiation, CRM usage, communication, sales math (targets, discounts, commission) and customer focus.",
  "HR Executive":
    "Entry-level HR executive / recruiter. Recruitment & onboarding, Indian labour law basics (PF, ESI, gratuity, leave), payroll basics, employee relations, HR policies, MS Excel, communication and ethics.",
  "QA Engineer":
    "Fresher / junior QA engineer. Testing fundamentals (STLC, levels, types), test case design techniques, defect life cycle, manual & API testing, automation basics (Selenium / Playwright), SQL for testers, Agile.",
};

const ids = "abcdefgh";

export interface SeedRoleBanksResult {
  roles: { name: string; added: number; total: number }[];
  demoDrive: { added: string[]; skipped: string[]; errors: string[] } | null;
}

/** Create/refresh the 4 role banks and add any missing questions. Idempotent (matches by question text). */
export async function seedDefaultRoleBanks(adminId: string): Promise<SeedRoleBanksResult> {
  const result: SeedRoleBanksResult = { roles: [], demoDrive: null };
  const roleIds: string[] = [];

  for (const [roleName, bank] of Object.entries(BANK)) {
    const description = ROLE_DESCRIPTIONS[roleName] ?? null;
    const role = await prisma.jobRole.upsert({
      where: { name: roleName },
      update: { active: true },
      create: { name: roleName, description, active: true },
    });
    if (!role.description && description) await prisma.jobRole.update({ where: { id: role.id }, data: { description } });
    roleIds.push(role.id);

    const existing = new Set(
      (await prisma.question.findMany({ where: { jobRoleId: role.id }, select: { stem: true } })).map((q) => q.stem.trim()),
    );
    let added = 0;

    for (const [difficulty, subject, topic, stem, opts, correct] of [...bank.mcq, ...APTITUDE]) {
      if (existing.has(stem)) continue;
      const multi = Array.isArray(correct);
      await prisma.question.create({
        data: {
          jobRoleId: role.id,
          type: multi ? "MULTIPLE_CHOICE" : "SINGLE_CHOICE",
          stem,
          options: opts.map((text, i) => ({ id: ids[i], text })),
          correctOptionIds: (multi ? correct : [correct]).map((i) => ids[i]),
          marks: difficulty === "HARD" ? 2 : 1,
          negativeMarks: 0,
          difficulty,
          subject,
          topic,
          tags: [roleName, subject],
          source: "MANUAL",
          status: "APPROVED",
          createdById: adminId,
          approvedById: adminId,
          approvedAt: new Date(),
        },
      });
      existing.add(stem);
      added++;
    }

    for (const s of bank.subjective) {
      if (existing.has(s.stem)) continue;
      const marks = s.rubric.reduce((a, [, m]) => a + m, 0);
      await prisma.question.create({
        data: {
          jobRoleId: role.id,
          type: "SUBJECTIVE",
          stem: s.stem,
          expectedAnswer: s.expected,
          rubric: s.rubric.map(([criterion, maxMarks]) => ({ criterion, maxMarks, description: "" })),
          marks,
          minWords: 30,
          maxWords: 300,
          difficulty: s.difficulty ?? "MEDIUM",
          subject: s.subject,
          topic: s.topic,
          tags: [roleName, s.subject],
          source: "MANUAL",
          status: "APPROVED",
          createdById: adminId,
          approvedById: adminId,
          approvedAt: new Date(),
        },
      });
      existing.add(s.stem);
      added++;
    }

    const total = await prisma.question.count({ where: { jobRoleId: role.id, status: "APPROVED" } });
    result.roles.push({ name: roleName, added, total });
  }

  // Demo drive: attach all 4 roles only if it has no roles yet (never touches real drives).
  const demo = await prisma.drive.findUnique({ where: { code: DEMO_DRIVE_CODE }, select: { id: true, _count: { select: { roles: true } } } });
  if (demo && demo._count.roles === 0) {
    const r = await addJobRolesToDrive(demo.id, roleIds, adminId);
    result.demoDrive = { added: r.added, skipped: r.skipped, errors: r.errors };
  }
  return result;
}

/**
 * Runs seedDefaultRoleBanks once per database. A Setting row is the marker: it is claimed
 * first (so two processes never seed together) and removed again if seeding fails, so the
 * next start retries. Called from instrumentation.ts on server start.
 */
export async function seedDefaultRoleBanksOnce(): Promise<void> {
  if (await prisma.setting.findUnique({ where: { key: MARKER_KEY }, select: { key: true } })) return;

  const admin = await prisma.user.findFirst({
    where: { role: "SYSTEM_ADMIN", active: true },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  if (!admin) {
    console.log("[seed] role banks: no active System admin yet — will try again on next start");
    return;
  }

  try {
    await prisma.setting.create({ data: { key: MARKER_KEY, value: { status: "running", startedAt: new Date().toISOString() } } });
  } catch {
    return; // another process claimed it
  }

  try {
    const r = await seedDefaultRoleBanks(admin.id);
    await prisma.setting.update({
      where: { key: MARKER_KEY },
      data: { value: { status: "done", doneAt: new Date().toISOString(), ...JSON.parse(JSON.stringify(r)) } },
    });
    for (const x of r.roles) console.log(`[seed] role bank ${x.name}: +${x.added} questions (${x.total} approved)`);
    if (r.demoDrive) {
      if (r.demoDrive.added.length) console.log(`[seed] demo drive roles added: ${r.demoDrive.added.join(", ")}`);
      for (const e of r.demoDrive.errors) console.log(`[seed] demo drive: ${e}`);
    }
  } catch (err) {
    await prisma.setting.delete({ where: { key: MARKER_KEY } }).catch(() => {});
    console.error("[seed] role banks failed, will retry on next start:", err);
  }
}
