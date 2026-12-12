import { z } from "zod";
import { AUDIENCE_VALUES } from "./experience-levels";
import { cleanExtra, normalize, validateField, type RegField } from "./registration-rules";

const trimmed = (min = 1, max = 200) => z.string().trim().min(min).max(max);

export const optionSchema = z.object({ id: z.string().min(1).max(8), text: trimmed(1, 1000) });

export const rubricSchema = z.object({
  criterion: trimmed(1, 200),
  maxMarks: z.coerce.number().positive().max(100),
  description: z.string().trim().max(1000).optional().default(""),
});

export const questionInputSchema = z
  .object({
    jobRoleId: z.string().min(1, "Choose the job role (question bank)"),
    type: z.enum(["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SUBJECTIVE"]),
    stem: trimmed(5, 5000),
    options: z.array(optionSchema).max(8).default([]),
    correctOptionIds: z.array(z.string()).default([]),
    explanation: z.string().trim().max(3000).optional().nullable(),
    expectedAnswer: z.string().trim().max(5000).optional().nullable(),
    rubric: z.array(rubricSchema).max(10).optional().nullable(),
    marks: z.coerce.number().positive().max(100),
    negativeMarks: z.coerce.number().min(0).max(100).default(0),
    minWords: z.coerce.number().int().min(0).max(5000).optional().nullable(),
    maxWords: z.coerce.number().int().min(1).max(5000).optional().nullable(),
    difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),
    // Optional: when empty the section (subject) name is used, so filters and AI context keep working.
    topic: z.string().trim().max(120).optional().nullable(),
    subject: z.string().trim().max(120).optional().nullable(),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    language: z.string().trim().min(2).max(10).default("en"),
  })
  .superRefine((q, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    if (q.type === "SUBJECTIVE") {
      if (!q.expectedAnswer && !(q.rubric && q.rubric.length))
        issue("rubric", "Subjective questions need a rubric or expected answer.");
      if (q.rubric && q.rubric.length) {
        const sum = q.rubric.reduce((a, r) => a + r.maxMarks, 0);
        if (Math.abs(sum - q.marks) > 0.001) issue("rubric", `Rubric marks (${sum}) must equal question marks (${q.marks}).`);
      }
      if (q.minWords && q.maxWords && q.minWords > q.maxWords) issue("minWords", "Min words cannot exceed max words.");
      return;
    }
    const ids = q.options.map((o) => o.id);
    if (new Set(ids).size !== ids.length) issue("options", "Option ids must be unique.");
    if (q.type === "TRUE_FALSE" && q.options.length !== 2) issue("options", "True/False needs exactly 2 options.");
    if (q.type !== "TRUE_FALSE" && q.options.length < 2) issue("options", "At least 2 options are required.");
    if (q.correctOptionIds.length === 0) issue("correctOptionIds", "Select the correct answer.");
    if (q.correctOptionIds.some((c) => !ids.includes(c))) issue("correctOptionIds", "Correct answer must be one of the options.");
    if ((q.type === "SINGLE_CHOICE" || q.type === "TRUE_FALSE") && q.correctOptionIds.length !== 1)
      issue("correctOptionIds", "Exactly one correct answer is required.");
  });

export type QuestionInput = z.infer<typeof questionInputSchema>;

/** A registration field: normalised, then checked with the same rules the form uses. */
const regField = (f: RegField, max = 300) =>
  z
    .string()
    .max(max)
    .optional()
    .default("")
    .transform((s) => normalize(f, s))
    .superRefine((v, ctx) => {
      const msg = validateField(f, v);
      if (msg) ctx.addIssue({ code: z.ZodIssueCode.custom, message: msg });
    });

export const registrationSchema = z.object({
  driveCode: trimmed(1, 80),
  roleId: z.string().trim().max(40).optional().default(""),
  rollNumber: regField("rollNumber", 60),
  fullName: regField("fullName"),
  email: regField("email"),
  mobile: regField("mobile", 30),
  // College / course: strict character rules apply only to typed values — the route checks them
  // when the drive has no fixed list (a value picked from the admin's list is matched instead).
  college: z.string().max(300).optional().default("").transform((v) => normalize("college", v)).pipe(z.string().min(1, "Enter your college / university.").max(150)),
  course: z.string().max(300).optional().default("").transform((v) => normalize("course", v)).pipe(z.string().min(1, "Enter your course.").max(60)),
  specialization: regField("specialization"),
  graduationYear: z
    .union([z.string(), z.number()])
    .transform((v) => String(v).trim())
    .superRefine((v, ctx) => {
      const msg = validateField("graduationYear", v);
      if (msg) ctx.addIssue({ code: z.ZodIssueCode.custom, message: msg });
    })
    .transform((v) => Number(v)),
  experienceYears: z.coerce.number().int().min(0, "Select your work experience.").max(10, "Select your work experience.").optional().default(0),
  extra: z
    .record(z.string().max(500))
    .optional()
    .default({})
    .transform((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k.slice(0, 60), cleanExtra(v)]))),
  consent: z.literal(true, { errorMap: () => ({ message: "You must accept the privacy notice to continue" }) }),
});

export const resumeSchema = z.object({
  driveCode: trimmed(1, 80),
  rollNumber: trimmed(1, 50).transform((s) => s.toUpperCase()),
  email: z.string().trim().toLowerCase().email(),
});

const optionalYears = z.preprocess(
  (v) => (v === "" || v == null ? null : v),
  z.coerce.number().int().min(0).max(10).nullable(),
);

export const driveInputSchema = z.object({
  name: trimmed(3, 160),
  code: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{2,60}$/, "Use only small letters, numbers and dashes (-), at least 3 characters"),
  // Rich text (HTML) from the editor; cleaned again in the action before saving.
  description: z.string().trim().max(60000, "About this drive is too long").optional().default(""),
  colleges: z.array(trimmed(1, 200)).default([]),
  eligibleCourses: z.array(trimmed(1, 120)).default([]),
  graduationYears: z.array(z.coerce.number().int().min(1950, "Year too old").max(2100, "Year too far ahead")).max(60).default([]),
  // Work experience in years, 0 = fresher, 10 = 10 or more. Empty = no limit.
  minExperienceYears: optionalYears,
  maxExperienceYears: optionalYears,
  startsAt: z.coerce.date().optional().nullable(),
  endsAt: z.coerce.date().optional().nullable(),
  status: z.enum(["DRAFT", "OPEN", "CLOSED", "ARCHIVED"]),
  // Tab-switch rule for this drive; DEFAULT = use Settings → Test security.
  tabSwitchPolicy: z
    .enum(["DEFAULT", "SUBMIT", "WARN", "OFF"])
    .optional()
    .default("DEFAULT")
    .transform((v) => (v === "DEFAULT" ? null : v)),
  tabSwitchWarnings: z.coerce.number().int().min(1, "Warnings: 1–5").max(5, "Warnings: 1–5").optional().nullable(),
  assessmentId: z.string().optional().nullable(),
  customFields: z
    .array(z.object({ key: z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/), label: trimmed(1, 80), required: z.boolean() }))
    .max(10)
    .default([]),
}).refine((d) => d.minExperienceYears == null || d.maxExperienceYears == null || d.minExperienceYears <= d.maxExperienceYears, {
  path: ["maxExperienceYears"],
  message: "Maximum experience must be the same as or more than the minimum.",
});

export const assessmentInputSchema = z
  .object({
    jobRoleId: z.string().min(1, "Choose the job role this assessment is for"),
    title: trimmed(3, 160),
    description: z.string().trim().max(3000).optional().default(""),
    instructions: z.string().trim().max(10000).optional().default(""),
    durationMinutes: z.coerce.number().int().min(1).max(600),
    passPercentage: z.coerce.number().min(0).max(100),
    conditionalPercentage: z.coerce.number().min(0).max(100).optional().nullable(),
    negativeMarking: z.boolean(),
    useSectionWeightage: z.boolean(),
    shuffleQuestions: z.boolean(),
    shuffleOptions: z.boolean(),
  })
  .refine((a) => a.conditionalPercentage == null || a.conditionalPercentage < a.passPercentage, {
    path: ["conditionalPercentage"],
    message: "Conditional mark must be lower than the pass mark",
  });

export const sectionInputSchema = z.object({
  title: trimmed(1, 120),
  description: z.string().trim().max(1000).optional().default(""),
  questionCount: z.coerce.number().int().min(1).max(500),
  weightage: z.coerce.number().min(0).max(100).default(1),
  minPercentage: z.coerce.number().min(0).max(100).optional().nullable(),
  easy: z.coerce.number().int().min(0).default(0),
  medium: z.coerce.number().int().min(0).default(0),
  hard: z.coerce.number().int().min(0).default(0),
});

export const saveBatchSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(40),
        answerOptionIds: z.array(z.string().max(8)).max(8).optional(),
        answerText: z.string().max(30000).optional(),
        markedForReview: z.boolean().optional(),
        visited: z.boolean().optional(),
        seq: z.number().int().min(1),
      }),
    )
    .min(1)
    .max(50),
});

export const aiGenerateSchema = z.object({
  subject: trimmed(1, 120),
  jobRoleId: z.string().trim().max(40).optional().default(""),
  jobRole: z.string().trim().max(120).optional().default(""),
  topic: trimmed(1, 200),
  count: z.coerce.number().int().min(1).max(200),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),
  type: z.enum(["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SUBJECTIVE"]),
  marks: z.coerce.number().positive().max(100),
  context: z.string().trim().max(4000).optional().default(""),
  language: z.string().trim().min(2).max(10).default("en"),
  // Prompt-engineering options (all optional; server turns them into fixed instructions)
  audience: z.enum(AUDIENCE_VALUES).optional().default("FRESHER"),
  cognitive: z.enum(["ANY", "RECALL", "UNDERSTAND", "APPLY", "ANALYZE"]).optional().default("ANY"),
  style: z.enum(["ANY", "CONCEPT", "SCENARIO", "CODE", "NUMERICAL", "CASE_STUDY"]).optional().default("ANY"),
  explanation: z.enum(["SHORT", "DETAILED"]).optional().default("SHORT"),
  avoid: z.string().trim().max(1000).optional().default(""),
  temperature: z.preprocess((v) => (v === "" || v == null ? undefined : v), z.coerce.number().min(0).max(2).optional()),
});

export function zodMessage(err: z.ZodError): string {
  return err.issues.map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message)).join("; ");
}

export function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of err.issues) {
    const k = String(i.path[0] ?? "_");
    if (!out[k]) out[k] = i.message;
  }
  return out;
}
