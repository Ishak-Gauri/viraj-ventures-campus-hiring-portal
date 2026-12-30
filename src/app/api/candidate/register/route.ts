import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { handleApiError, jsonError, jsonOk, readJson } from "@/lib/api";
import { fieldErrors, registrationSchema } from "@/lib/validators";
import { newNonce } from "@/lib/attempt-service";
import { getCandidateSession, setCandidateSession } from "@/lib/candidate-session";
import { audit } from "@/lib/audit";
import type { DriveCustomField } from "@/lib/types";
import { newCandidateCode } from "@/lib/candidate-code";
import { nameKey, tidyName, validateField } from "@/lib/registration-rules";
import {
  effectiveExperience,
  experienceProblem,
  hasOwnExperience,
} from "@/lib/eligibility";
import { queueRegistrationMail } from "@/lib/mail/notify";

export const dynamic = "force-dynamic";

const norm = (s: string) => s.trim().toLowerCase();

const normalizeRollNumber = (value: string) => {
  const normalized = value.trim().toUpperCase();

  if (/^\d+$/.test(normalized)) {
    return normalized.replace(/^0+/, "") || "0";
  }

  return normalized;
};

export async function POST(req: Request) {
  try {
    const body = await readJson(req, 32 * 1024);
    const parsed = registrationSchema.safeParse(body);
    if (!parsed.success)
      return jsonError(
        400,
        "Please correct the highlighted fields.",
        "VALIDATION",
        { fields: fieldErrors(parsed.error) },
      );
    const d = parsed.data;
    const canonicalRollNumber = normalizeRollNumber(d.rollNumber);

    // "Back — edit my details" from the instructions page: change this browser's own registration,
    // only while the test has not started.
    let editing: { candidateId: string; attemptId: string; driveId: string; roleId: string | null } | null = null;
    if ((body as { update?: unknown } | null)?.update === true) {
      const session = await getCandidateSession();
      const att = session
        ? await prisma.attempt.findUnique({
            where: { id: session.aid },
            select: { id: true, state: true, sessionNonce: true, candidateId: true, candidate: { select: { driveId: true, roleId: true } } },
          })
        : null;
      if (!session || !att || att.sessionNonce !== session.nonce)
        return jsonError(401, "Your session has ended. Open the drive link again to continue.", "NO_SESSION");
      if (att.state !== "REGISTERED")
        return jsonError(409, "Your test has already started, so your details can no longer be changed. Contact the recruitment team if something is wrong.", "ALREADY_STARTED");
      editing = { candidateId: att.candidateId, attemptId: att.id, driveId: att.candidate.driveId, roleId: att.candidate.roleId };
    }
    const drive = await prisma.drive.findUnique({
      where: { code: d.driveCode.toLowerCase() },
      include: {
        assessment: { select: { id: true, status: true, version: true } },
        roles: {
          include: {
            assessment: { select: { id: true, status: true, version: true } },
          },
        },
      },
    });
    if (editing && drive && drive.id !== editing.driveId)
      return jsonError(403, "You are registered for a different drive.", "WRONG_DRIVE");
    if (!drive || drive.status !== "OPEN")
      return jsonError(
        404,
        "This recruitment drive is not open for registration.",
        "DRIVE_CLOSED",
      );
    const now = new Date();
    if (drive.endsAt && now >= drive.endsAt)
      return jsonError(
        409,
        "Registration for this drive has closed.",
        "DRIVE_CLOSED",
      );

    // Role-wise tests: the chosen role decides which assessment the candidate takes.
    let assessment = drive.assessment;
    let roleId: string | null = null;
    let chosenRole: (typeof drive.roles)[number] | null = null;
    if (drive.roles.length) {
      const role = drive.roles.find((r) => r.id === d.roleId);
      chosenRole = role ?? null;
      if (!role)
        return jsonError(
          422,
          "Please select the job role you are applying for.",
          "VALIDATION",
          { fields: { roleId: "Select a role" } },
        );
      assessment = role.assessment;
      roleId = role.id;
    }
    if (!assessment || !["PUBLISHED", "ACTIVE"].includes(assessment.status))
      return jsonError(
        409,
        "The assessment for this role is not available yet.",
        "ASSESSMENT_UNAVAILABLE",
      );
    const test = assessment;

    // Eligibility (SRD §5.1.1)
    const fields: Record<string, string> = {};
    // Typed (free-text) college / course must follow the character rules; list values are matched below.
    if (!drive.colleges.length) {
      const m = validateField("college", d.college);
      if (m) fields.college = m;
    }
    if (!drive.eligibleCourses.length) {
      const m = validateField("course", d.course);
      if (m) fields.course = m;
    }
    if (
      drive.colleges.length &&
      !drive.colleges.some((c) => norm(c) === norm(d.college))
    )
      fields.college = "Your college is not eligible for this drive.";
    if (
      drive.eligibleCourses.length &&
      !drive.eligibleCourses.some((c) => norm(c) === norm(d.course))
    )
      fields.course = "Your course is not eligible for this drive.";
    if (
      drive.graduationYears.length &&
      !drive.graduationYears.includes(d.graduationYear)
    )
      fields.graduationYear =
        "Your graduation year is not eligible for this drive.";
    // Work experience: the chosen role's own rule when it has one, otherwise the drive's.
    const exp = effectiveExperience(drive, chosenRole);
    const expProblem = experienceProblem(
      d.experienceYears,
      exp.min,
      exp.max,
      hasOwnExperience(chosenRole) && chosenRole
        ? `the ${chosenRole.title} role`
        : "this drive",
    );
    if (expProblem) fields.experienceYears = expProblem;
    const custom =
      (drive.customFields as unknown as DriveCustomField[] | null) ?? [];
    const extra: Record<string, string> = {};
    for (const f of custom) {
      const v = (d.extra[f.key] ?? "").trim();
      if (f.required && !v)
        fields[`extra.${f.key}`] = `${f.label} is required.`;
      if (v) extra[f.key] = v.slice(0, 500);
    }
    if (Object.keys(fields).length)
      return jsonError(
        422,
        "You are not eligible or some details are missing.",
        "INELIGIBLE",
        { fields },
      );

    // One spelling per college: the drive's own list entry, else the spelling already used in this
    // drive, else a tidy version of what was typed ("QUANTUM" / "qUantum" → "Quantum").
    let college = tidyName(d.college);
    const listed = drive.colleges.find((c) => nameKey(c) === nameKey(d.college));
    if (listed) college = listed;
    else {
      const used = await prisma.candidate.findFirst({
        where: { driveId: drive.id, college: { equals: college, mode: "insensitive" } },
        select: { college: true },
      });
      if (used) college = used.college;
    }

    const existingCandidates = await prisma.candidate.findMany({
      where: { driveId: drive.id, ...(editing ? { id: { not: editing.candidateId } } : {}) },
      select: {
        email: true,
        rollNumber: true,
        mobile: true,
      },
    });

    const dup = existingCandidates.find(
      (candidate) =>
        candidate.email === d.email ||
        normalizeRollNumber(candidate.rollNumber) === canonicalRollNumber ||
        candidate.mobile === d.mobile,
    );

    if (dup) {
      const dupFields: Record<string, string> = {};

      if (dup.email === d.email) {
        dupFields.email = "This email is already registered for this drive.";
      }

      if (normalizeRollNumber(dup.rollNumber) === canonicalRollNumber) {
        dupFields.rollNumber =
          "This roll number is already registered for this drive.";
      }

      if (dup.mobile === d.mobile) {
        dupFields.mobile =
          "This mobile number is already registered for this drive.";
      }

      return jsonError(
        409,
        "You are already registered for this drive (one attempt per candidate). Contact the recruitment team if you need help.",
        "DUPLICATE",
        { fields: dupFields },
      );
    }

    if (editing) {
      const ed = editing;
      try {
        await prisma.$transaction(async (tx) => {
          await tx.candidate.update({
            where: { id: ed.candidateId },
            data: {
              roleId,
              rollNumber: canonicalRollNumber,
              fullName: d.fullName,
              email: d.email,
              mobile: d.mobile,
              college,
              course: d.course,
              specialization: d.specialization || null,
              graduationYear: d.graduationYear,
              experienceYears: d.experienceYears,
              extra: extra as Prisma.InputJsonValue,
            },
          });
          // A different job role means a different test (only possible before it starts).
          if (roleId !== ed.roleId)
            await tx.attempt.update({
              where: { id: ed.attemptId },
              data: { assessmentId: test.id, assessmentVersion: test.version },
            });
        });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")
          return jsonError(409, "These details are already registered for this drive by someone else.", "DUPLICATE");
        throw err;
      }
      await audit({ type: "CANDIDATE", id: ed.candidateId }, "candidate.details_updated", { type: "Drive", id: drive.id }, roleId !== ed.roleId ? { roleChanged: true } : undefined);
      return jsonOk({ ok: true, updated: true, redirect: "/assessment" });
    }

    const nonce = newNonce();
    let created: {
      candidateId: string;
      attemptId: string;
      code: string;
    } | null = null;
    for (let tries = 0; tries < 3 && !created; tries++) {
      const code = newCandidateCode();
      try {
        created = await prisma.$transaction(async (tx) => {
          const c = await tx.candidate.create({
            data: {
              candidateCode: code,
              driveId: drive.id,
              roleId,
              rollNumber: canonicalRollNumber,
              fullName: d.fullName,
              email: d.email,
              mobile: d.mobile,
              college,
              course: d.course,
              specialization: d.specialization || null,
              graduationYear: d.graduationYear,
              experienceYears: d.experienceYears,
              extra: extra as Prisma.InputJsonValue,
              consentAt: now,
            },
          });
          const a = await tx.attempt.create({
            data: {
              candidateId: c.id,
              assessmentId: test.id,
              assessmentVersion: test.version,
              sessionNonce: nonce,
              ip:
                req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
                null,
              userAgent: req.headers.get("user-agent")?.slice(0, 300) ?? null,
            },
          });
          return { candidateId: c.id, attemptId: a.id, code };
        });
      } catch (err) {
        const target = String(
          (err as { meta?: { target?: unknown } })?.meta?.target ?? "",
        );
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002" &&
          target.includes("candidateCode")
        )
          continue;
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002"
        ) {
          return jsonError(
            409,
            "You are already registered for this drive (one attempt per candidate). Contact the recruitment team if you need help.",
            "DUPLICATE",
          );
        }
        throw err;
      }
    }
    if (!created)
      return jsonError(
        500,
        "Could not create your registration. Please try again.",
        "INTERNAL",
      );

    await setCandidateSession({
      sub: created.candidateId,
      aid: created.attemptId,
      nonce,
    });
    await audit(
      { type: "CANDIDATE", id: created.candidateId },
      "candidate.registered",
      { type: "Drive", id: drive.id },
    );
    await queueRegistrationMail(created.candidateId); // sent by the worker; never blocks registration

    return jsonOk({
      ok: true,
      candidateId: created.code,
      redirect: "/assessment",
    });
  } catch (err) {
    return handleApiError(err);
  }
}
