"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { driveInputSchema, fieldErrors } from "@/lib/validators";
import { parseList } from "@/lib/utils";
import { htmlToText, sanitizeHtml } from "@/lib/rich-html";
import { queueCampusDriveLiveMail } from "@/lib/mail/notify";
import type { ActionState } from "@/lib/action-state";
import type { RoleTestOptions } from "@/lib/role-setup";
import {
  MIN_TOTAL,
  countsFromSnapshot,
  sameCounts,
} from "@/lib/role-test-counts";

function parseCustomFields(raw: FormDataEntryValue | null) {
  // One per line: "key: Label" — append * for required. e.g. "cgpa: CGPA*"
  return String(raw ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [k, ...rest] = l.split(":");
      let label = rest.join(":").trim() || k.trim();
      const required = label.endsWith("*");
      if (required) label = label.slice(0, -1).trim();
      return { key: k.trim(), label, required };
    });
}

/**
 * The admin's "how many questions from each part" numbers for one role:
 * role knowledge + aptitude + written answer. Returns {} when the form has none of the fields.
 */
function readCounts(
  fd: FormData,
  names: { core: string; aptitude: string; written: string },
): { counts?: RoleTestOptions; error?: string } {
  const raw = [
    fd.get(names.core),
    fd.get(names.aptitude),
    fd.get(names.written),
  ];
  if (raw.every((v) => v === null)) return {};
  const [core, aptitude, written] = raw.map((v) =>
    Math.round(Number(String(v ?? "").trim() || 0)),
  );
  if (
    [core, aptitude, written].some(
      (n) => !Number.isFinite(n) || n < 0 || n > 500,
    )
  )
    return { error: "Question counts must be numbers between 0 and 500." };
  if (core < 1) return { error: "Role knowledge needs at least 1 question." };
  if (core + aptitude + written < MIN_TOTAL)
    return { error: `A test needs at least ${MIN_TOTAL} questions in total.` };
  return {
    counts: {
      coreQuestions: core,
      aptitudeQuestions: aptitude,
      writtenQuestions: written,
    },
  };
}

/** Counts for every role ticked on the drive form (fields roleCore_<id>, roleApt_<id>, roleWritten_<id>). */
function parseRoleCounts(
  fd: FormData,
  roleIds: string[],
): { perRole: Record<string, RoleTestOptions>; error?: string } {
  const perRole: Record<string, RoleTestOptions> = {};
  for (const id of roleIds) {
    const r = readCounts(fd, {
      core: `roleCore_${id}`,
      aptitude: `roleApt_${id}`,
      written: `roleWritten_${id}`,
    });
    if (r.error) return { perRole, error: r.error };
    if (r.counts) perRole[id] = r.counts;
  }
  return { perRole };
}

/** One experience select: "" = no limit, else 0–10 years. */
function readYears(v: FormDataEntryValue | null): number | null | "bad" {
  const t = String(v ?? "").trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isInteger(n) && n >= 0 && n <= 10 ? n : "bad";
}

/** Work experience rule per ticked role (fields roleExpMin_<id>, roleExpMax_<id>). */
function parseRoleExperience(
  fd: FormData,
  roleIds: string[],
): { perRole: Record<string, { min: number | null; max: number | null }>; error?: string } {
  const perRole: Record<string, { min: number | null; max: number | null }> = {};
  for (const id of roleIds) {
    const min = readYears(fd.get(`roleExpMin_${id}`));
    const max = readYears(fd.get(`roleExpMax_${id}`));
    if (min === "bad" || max === "bad") return { perRole, error: "Work experience must be between Fresher and 10+ years." };
    if (min != null && max != null && min > max)
      return { perRole, error: "For each job role, the maximum experience must be the same as or more than the minimum." };
    perRole[id] = { min, max };
  }
  return { perRole };
}

/** "IIT Roorkee — Software Engineer 2027" → "iit-roorkee-software-engineer-2027" (unique). */
async function autoCode(name: string, exceptId: string | null) {
  let base = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/g, "");
  if (base.length < 3) base = `drive-${base || Date.now().toString(36)}`;
  for (let i = 1; i < 50; i++) {
    const code = i === 1 ? base : `${base}-${i}`;
    const hit = await prisma.drive.findUnique({
      where: { code },
      select: { id: true },
    });
    if (!hit || hit.id === exceptId) return code;
  }
  return `${base}-${Date.now().toString(36)}`;
}

export async function saveDrive(
  id: string | null,
  _: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const user = await requireStaff("drives.manage");
  const rawName = String(fd.get("name") ?? "").trim();
  const rawCode = String(fd.get("code") ?? "").trim();
  const parsed = driveInputSchema.safeParse({
    name: rawName,
    code: rawCode || (rawName.length >= 3 ? await autoCode(rawName, id) : ""),
    description: fd.get("description") ?? "",
    status: fd.get("status"),
    tabSwitchPolicy: fd.get("tabSwitchPolicy") || "DEFAULT",
    tabSwitchWarnings:
      fd.get("tabSwitchPolicy") === "WARN"
        ? fd.get("tabSwitchWarnings") || 1
        : null,
    assessmentId: fd.get("assessmentId") || null,
    colleges: parseList(fd.get("colleges")),
    eligibleCourses: parseList(fd.get("eligibleCourses")),
    graduationYears: parseList(fd.get("graduationYears")),
    minExperienceYears: fd.get("minExperienceYears"),
    maxExperienceYears: fd.get("maxExperienceYears"),
    startsAt: fd.get("startsAt") || null,
    endsAt: fd.get("endsAt") || null,
    customFields: parseCustomFields(fd.get("customFields")),
  });
  if (!parsed.success)
    return {
      error: "Please fix the highlighted fields.",
      fields: fieldErrors(parsed.error),
    };
  const d = parsed.data;
  if (d.startsAt && d.endsAt && d.endsAt <= d.startsAt)
    return {
      error: "End time must be after start time.",
      fields: { endsAt: "Must be after start" },
    };
  if (d.status === "OPEN" && d.endsAt && d.endsAt <= new Date())
    return {
      error:
        "Registration for this drive has already ended. Please extend the end date (Registration ends) and save to open it again.",
      fields: { endsAt: "Please extend the end date — it is already over" },
    };

  const pickedRoles = fd.getAll("jobRoleIds").map(String).filter(Boolean);
  const roleMins = Math.round(Number(fd.get("roleDurationMinutes") || 0));
  if (roleMins && (roleMins < 5 || roleMins > 600))
    return {
      error: "Test time must be between 5 and 600 minutes.",
      fields: {},
    };
  const roleCounts = parseRoleCounts(fd, pickedRoles);
  if (roleCounts.error) return { error: roleCounts.error, fields: {} };
  const roleExperience = parseRoleExperience(fd, pickedRoles);
  if (roleExperience.error) return { error: roleExperience.error, fields: {} };

  if (d.status === "OPEN" && pickedRoles.length === 0) {
    const liveRoles = id
      ? await prisma.driveRole.count({
          where: {
            driveId: id,
            assessment: { status: { in: ["PUBLISHED", "ACTIVE"] } },
          },
        })
      : 0;
    if (!liveRoles) {
      if (!d.assessmentId)
        return {
          error:
            "Attach a published assessment (or add job roles) before opening the drive.",
          fields: { assessmentId: "Required to open" },
        };
      const a = await prisma.assessment.findUnique({
        where: { id: d.assessmentId },
        select: { status: true },
      });
      if (!a || !["PUBLISHED", "ACTIVE"].includes(a.status))
        return {
          error:
            "The attached assessment must be published before the drive can be opened.",
          fields: { assessmentId: "Not published" },
        };
    }
  }

  // "About this drive" is rich text: keep only safe HTML (no scripts, styles or unsafe links).
  const description = d.description ? sanitizeHtml(d.description) : "";
  if (htmlToText(description).length > 20000)
    return { error: "About this drive is too long (max 20,000 characters).", fields: { description: "Too long" } };
  const data = {
    ...d,
    description: htmlToText(description) || /<(img|iframe|video)/i.test(description) ? description : null,
    customFields: d.customFields as unknown as Prisma.InputJsonValue,
  };

  try {
    if (id) {
      const existing = await prisma.drive.findUniqueOrThrow({
        where: { id },
        select: {
          assessmentId: true,
          _count: { select: { candidates: true } },
        },
      });
      if (
        existing._count.candidates > 0 &&
        existing.assessmentId !== d.assessmentId
      )
        return {
          error:
            "Candidates have already registered — the assessment can no longer be changed for this drive.",
          fields: { assessmentId: "Locked" },
        };
      await prisma.drive.update({ where: { id }, data });
      await audit(
        { type: "STAFF", id: user.id },
        "drive.updated",
        { type: "Drive", id },
        { status: d.status },
      );
      await syncCampusRequest(id, d.status);
    } else {
      const created = await prisma.drive.create({
        data: { ...data, createdById: user.id },
      });
      id = created.id;
      await audit({ type: "STAFF", id: user.id }, "drive.created", {
        type: "Drive",
        id,
      });
      // Created from a college's campus request → that request becomes "Drive scheduled" and remembers the drive.
      const fromRequest = String(fd.get("campusRequestId") ?? "").trim();
      if (fromRequest) {
        await prisma.campusRequest.updateMany({
          where: { id: fromRequest, driveId: null },
          data: { driveId: created.id, status: "SCHEDULED" },
        });
        revalidatePath("/console/campus-requests");
      }
    }
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    )
      return {
        error:
          "This drive link is already used by another drive. Change the link a little (for example add -2).",
        fields: { code: "Already used" },
      };
    throw err;
  }
  // Job roles picked on the form (New drive page)
  if (pickedRoles.length && id) {
    const { addJobRolesToDrive } = await import("@/lib/role-setup");
    const r = await addJobRolesToDrive(
      id,
      pickedRoles,
      user.id,
      roleMins ? { durationMinutes: roleMins } : {},
      roleCounts.perRole,
      roleExperience.perRole,
    );
    const live = await prisma.driveRole.count({
      where: {
        driveId: id,
        assessment: { status: { in: ["PUBLISHED", "ACTIVE"] } },
      },
    });
    if (d.status === "OPEN" && !live && !d.assessmentId)
      await prisma.drive.update({ where: { id }, data: { status: "DRAFT" } });
    if (r.errors.length) {
      await queueCampusDriveLiveMail(id);
      revalidatePath("/console/drives");
      redirect(
        `/console/drives/${id}?notice=${encodeURIComponent(`Drive saved. Some roles could not be added: ${r.errors.join(" ")}`)}`,
      );
    }
  }
  // Drive made for a college and now open → the coordinator gets the link, dates and roles (once).
  if (id) await queueCampusDriveLiveMail(id);
  revalidatePath("/console/drives");
  revalidatePath("/");
  redirect("/console/drives");
}

/** "Create drive for this college" button: same as saveDrive, and remembers which campus request the drive is for. */
export async function saveDriveFromRequest(
  requestId: string,
  _: ActionState,
  fd: FormData,
): Promise<ActionState> {
  fd.set("campusRequestId", requestId);
  return saveDrive(null, _, fd);
}

/**
 * Keep the campus request that this drive was made for in step with the drive:
 * drive Closed / Archived → request Closed; drive Open again → request Drive scheduled.
 */
async function syncCampusRequest(driveId: string, driveStatus: string) {
  if (driveStatus === "CLOSED" || driveStatus === "ARCHIVED")
    await prisma.campusRequest.updateMany({
      where: { driveId, NOT: { status: "CLOSED" } },
      data: { status: "CLOSED" },
    });
  else if (driveStatus === "OPEN") {
    await prisma.campusRequest.updateMany({
      where: { driveId, status: "CLOSED" },
      data: { status: "SCHEDULED" },
    });
    await queueCampusDriveLiveMail(driveId);
  }
  revalidatePath("/console/campus-requests");
}

export async function duplicateDrive(id: string) {
  const user = await requireStaff("drives.manage");
  const d = await prisma.drive.findUniqueOrThrow({ where: { id } });
  const copy = await prisma.drive.create({
    data: {
      name: `${d.name} (copy)`,
      code: `${d.code}-copy-${Date.now().toString(36).slice(-4)}`,
      description: d.description,
      colleges: d.colleges,
      eligibleCourses: d.eligibleCourses,
      graduationYears: d.graduationYears,
      minExperienceYears: d.minExperienceYears,
      maxExperienceYears: d.maxExperienceYears,
      customFields: (d.customFields ?? undefined) as
        | Prisma.InputJsonValue
        | undefined,
      assessmentId: d.assessmentId,
      tabSwitchPolicy: d.tabSwitchPolicy,
      tabSwitchWarnings: d.tabSwitchWarnings,
      status: "DRAFT",
      createdById: user.id,
    },
  });
  await audit(
    { type: "STAFF", id: user.id },
    "drive.duplicated",
    { type: "Drive", id: copy.id },
    { from: id },
  );
  redirect(`/console/drives/${copy.id}`);
}

// ─── Job roles (role-wise tests inside one drive) ─────────────────────

export async function addRole(
  driveId: string,
  _: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const user = await requireStaff("drives.manage");
  const title = String(fd.get("title") ?? "").trim();
  const description = String(fd.get("description") ?? "").trim();
  const assessmentId = String(fd.get("assessmentId") ?? "");
  if (title.length < 2)
    return { error: "Enter a role name, e.g. Software Engineer." };
  const a = await prisma.assessment.findUnique({
    where: { id: assessmentId },
    select: { status: true },
  });
  if (!a) return { error: "Choose the assessment for this role." };
  try {
    const order = await prisma.driveRole.count({ where: { driveId } });
    const role = await prisma.driveRole.create({
      data: {
        driveId,
        title: title.slice(0, 120),
        description: description.slice(0, 300) || null,
        assessmentId,
        order,
      },
    });
    await audit(
      { type: "STAFF", id: user.id },
      "drive.role_added",
      { type: "Drive", id: driveId },
      { roleId: role.id, title },
    );
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    )
      return { error: "This role already exists in the drive." };
    throw err;
  }
  revalidatePath(`/console/drives/${driveId}`);
  return {
    ok: true,
    message: ["PUBLISHED", "ACTIVE"].includes(a.status)
      ? "Role added."
      : "Role added. Publish its assessment so candidates can choose it.",
  };
}

/** Edit page: set (or clear) the work experience rule of one job role in a drive. */
export async function updateRoleExperience(
  driveId: string,
  roleId: string,
  _: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const user = await requireStaff("drives.manage");
  const min = readYears(fd.get("minExperienceYears"));
  const max = readYears(fd.get("maxExperienceYears"));
  if (min === "bad" || max === "bad") return { error: "Work experience must be between Fresher and 10+ years." };
  if (min != null && max != null && min > max) return { error: "Maximum must be the same as or more than the minimum." };
  const role = await prisma.driveRole.findFirst({ where: { id: roleId, driveId }, select: { title: true } });
  if (!role) return { error: "This job role is no longer in the drive." };
  await prisma.driveRole.update({ where: { id: roleId }, data: { minExperienceYears: min, maxExperienceYears: max } });
  await audit({ type: "STAFF", id: user.id }, "drive.role_experience", { type: "Drive", id: driveId }, { title: role.title, min, max });
  revalidatePath(`/console/drives/${driveId}`);
  revalidatePath("/");
  return { ok: true };
}

export async function deleteRole(driveId: string, roleId: string) {
  const user = await requireStaff("drives.manage");
  const used = await prisma.candidate.count({ where: { roleId } });
  if (used > 0)
    throw new Error(
      "Candidates have registered for this role; it cannot be removed.",
    );
  await prisma.driveRole.delete({ where: { id: roleId, driveId } });
  await audit(
    { type: "STAFF", id: user.id },
    "drive.role_removed",
    { type: "Drive", id: driveId },
    { roleId },
  );
  revalidatePath(`/console/drives/${driveId}`);
}

/**
 * EDIT: change how many questions a role's test has in this drive (role knowledge + aptitude + written).
 * `driveRoleId` is the id of the role row inside the drive. The role's standard test is never changed:
 * the drive is pointed to a test with the new counts (built from the question bank if it does not exist yet).
 * Allowed only while nobody has registered for that role (candidates who already registered keep their test).
 */
export async function updateRoleTest(
  driveId: string,
  driveRoleId: string,
  _: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const user = await requireStaff("drives.manage");
  const role = await prisma.driveRole.findFirst({
    where: { id: driveRoleId, driveId },
    select: {
      id: true,
      title: true,
      assessmentId: true,
      assessment: {
        select: {
          jobRoleId: true,
          durationMinutes: true,
          publishedSnapshot: true,
        },
      },
    },
  });
  if (!role) return { error: "This role was not found in the drive." };
  const jobRoleId = role.assessment.jobRoleId;
  if (!jobRoleId)
    return {
      error:
        "This role uses a hand-made test. Change its questions under Test papers.",
    };
  const used = await prisma.candidate.count({ where: { roleId: driveRoleId } });
  if (used > 0)
    return {
      error: `${used} candidate(s) have already registered for this role, so its test can no longer be changed.`,
    };

  const read = readCounts(fd, {
    core: "core",
    aptitude: "aptitude",
    written: "written",
  });
  if (read.error || !read.counts)
    return { error: read.error ?? "Enter the number of questions." };
  const mins = Math.round(Number(fd.get("durationMinutes") || 0));
  if (mins && (mins < 5 || mins > 600))
    return { error: "Test time must be between 5 and 600 minutes." };

  // Nothing changed (same numbers and same test time): do not build another test.
  const now = countsFromSnapshot(role.assessment.publishedSnapshot);
  const asked = {
    core: read.counts.coreQuestions ?? 0,
    aptitude: read.counts.aptitudeQuestions ?? 0,
    written: read.counts.writtenQuestions ?? 0,
  };
  if (
    now &&
    sameCounts(now, asked) &&
    (!mins || mins === role.assessment.durationMinutes)
  )
    return { ok: true, message: "Already set to these numbers." };

  const { ensureRoleAssessment } = await import("@/lib/role-setup");
  let test;
  try {
    test = await ensureRoleAssessment(jobRoleId, user.id, {
      ...read.counts,
      ...(mins ? { durationMinutes: mins } : {}),
    });
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : "Could not build the test.",
    };
  }
  if (test.id !== role.assessmentId) {
    await prisma.driveRole.update({
      where: { id: driveRoleId },
      data: { assessmentId: test.id },
    });
    await audit(
      { type: "STAFF", id: user.id },
      "drive.role_test_changed",
      { type: "Drive", id: driveId },
      {
        role: role.title,
        from: role.assessmentId,
        to: test.id,
        ...read.counts,
      },
    );
  }
  revalidatePath(`/console/drives/${driveId}`);
  revalidatePath("/console/drives");
  revalidatePath("/console/assessments");
  revalidatePath("/");
  return {
    ok: true,
    message:
      test.id === role.assessmentId
        ? "Already set to these numbers."
        : `Saved. This role now uses "${test.title}".`,
  };
}

// ─── Quick status / delete from the list ───────────────────────────────

const ENDED_NOTICE =
  "Registration for this drive has already ended. Please extend the end date (Registration ends) and save to open it again.";

export async function setDriveStatus(
  id: string,
  status: "DRAFT" | "OPEN" | "CLOSED" | "ARCHIVED",
) {
  const user = await requireStaff("drives.manage");
  if (status === "OPEN") {
    const d = await prisma.drive.findUniqueOrThrow({
      where: { id },
      select: {
        endsAt: true,
        assessment: { select: { status: true } },
        roles: { select: { assessment: { select: { status: true } } } },
      },
    });
    // An ended drive cannot be opened as it is — send the admin to the form to extend the end date.
    if (d.endsAt && d.endsAt <= new Date())
      redirect(
        `/console/drives/${id}?notice=${encodeURIComponent(ENDED_NOTICE)}#endsAt`,
      );
    const live = (s?: { status: string } | null) =>
      !!s && ["PUBLISHED", "ACTIVE"].includes(s.status);
    if (!(d.roles.some((r) => live(r.assessment)) || live(d.assessment)))
      throw new Error(
        "Attach a published assessment (or a job role with one) before opening the drive.",
      );
  }
  await prisma.drive.update({ where: { id }, data: { status } });
  await audit(
    { type: "STAFF", id: user.id },
    "drive.status",
    { type: "Drive", id },
    { status },
  );
  await syncCampusRequest(id, status);
  revalidatePath("/console/drives");
  revalidatePath("/console/links");
}

/** Coordinators who were told about this drive (or whose request shows it scheduled) get a "drive cancelled" e-mail. */
async function mailDriveCancelled(driveId: string, driveName: string) {
  const reqs = await prisma.campusRequest.findMany({
    where: { driveId, OR: [{ driveMailSentAt: { not: null } }, { status: "SCHEDULED" }] },
    select: { id: true, email: true, coordinatorName: true, collegeName: true },
  });
  if (!reqs.length) return;
  const { queueCampusDeclinedMail } = await import("@/lib/mail/notify");
  for (const r of reqs)
    await queueCampusDeclinedMail({
      to: r.email,
      coordinatorName: r.coordinatorName,
      collegeName: r.collegeName,
      reference: r.id.slice(-6).toUpperCase(),
      kind: "drive",
      driveName,
    });
}

export async function deleteDrive(id: string) {
  const user = await requireStaff("drives.manage");
  const d = await prisma.drive.findUniqueOrThrow({
    where: { id },
    select: { name: true, _count: { select: { candidates: true } } },
  });
  if (d._count.candidates)
    throw new Error(
      "Candidates have registered for this drive. Archive it instead.",
    );
  await mailDriveCancelled(id, d.name);
  await prisma.campusRequest.updateMany({
    where: { driveId: id },
    data: { driveId: null, status: "CONTACTED" },
  }); // the college can get a new drive
  await prisma.drive.delete({ where: { id } }); // drive roles cascade
  await audit(
    { type: "STAFF", id: user.id },
    "drive.deleted",
    { type: "Drive", id },
    { name: d.name },
  );
  revalidatePath("/console/drives");
}

// ─── Add roles straight from the role banks (auto-builds a test if none is published) ───

export async function addRolesFromBanks(
  driveId: string,
  _: ActionState,
  fd: FormData,
): Promise<ActionState> {
  const user = await requireStaff("drives.manage");
  const ids = fd.getAll("jobRoleIds").map(String).filter(Boolean);
  if (!ids.length) return { error: "Tick at least one role." };
  const { addJobRolesToDrive } = await import("@/lib/role-setup");
  const mins = Math.round(Number(fd.get("durationMinutes") || 0));
  if (mins && (mins < 5 || mins > 600))
    return { error: "Test time must be between 5 and 600 minutes." };
  const counts = parseRoleCounts(fd, ids);
  if (counts.error) return { error: counts.error };
  const r = await addJobRolesToDrive(
    driveId,
    ids,
    user.id,
    mins ? { durationMinutes: mins } : {},
    counts.perRole,
  );
  revalidatePath(`/console/drives/${driveId}`);
  revalidatePath("/console/drives");
  revalidatePath("/console/assessments");
  revalidatePath("/");
  const parts = [
    r.added.length ? `Added: ${r.added.join(", ")}.` : "",
    r.builtTests.length ? `Built & published: ${r.builtTests.join(", ")}.` : "",
    r.skipped.length ? `Already in drive: ${r.skipped.join(", ")}.` : "",
  ].filter(Boolean);
  if (r.errors.length) return { error: [...parts, ...r.errors].join(" ") };
  return { ok: true, message: parts.join(" ") || "Nothing to add." };
}

/** Delete a drive together with all its candidates and their test answers (System admin). */
export async function deleteDriveWithCandidates(id: string) {
  const user = await requireStaff("candidates.delete");
  const d = await prisma.drive.findUniqueOrThrow({
    where: { id },
    select: { name: true, _count: { select: { candidates: true } } },
  });
  await mailDriveCancelled(id, d.name);
  await prisma.campusRequest.updateMany({
    where: { driveId: id },
    data: { driveId: null, status: "CONTACTED" },
  });
  await prisma.$transaction([
    prisma.attempt.deleteMany({ where: { candidate: { driveId: id } } }),
    prisma.candidate.deleteMany({ where: { driveId: id } }),
    prisma.drive.delete({ where: { id } }),
  ]);
  await audit(
    { type: "STAFF", id: user.id },
    "drive.deleted_with_candidates",
    { type: "Drive", id },
    { name: d.name, candidates: d._count.candidates },
  );
  revalidatePath("/console/drives");
  revalidatePath("/console");
  revalidatePath("/console/candidates");
}

/**
 * Test papers page → "Add to drive": the paper becomes a job role of the drive (role name = the
 * paper's job role, else the paper's title). Rules:
 *  - only published papers (students can only take published tests)
 *  - never twice in one drive
 *  - a role of the same name with no candidates gets this paper as its new test; with candidates it is left alone
 *  - a drive that runs one common test and already has candidates is not changed
 */
export async function addPaperToDrive(assessmentId: string, _: ActionState, fd: FormData): Promise<ActionState> {
  const user = await requireStaff("drives.manage");
  const driveId = String(fd.get("driveId") ?? "").trim();
  if (!driveId) return { error: "Choose a drive first." };
  const [paper, drive] = await Promise.all([
    prisma.assessment.findUnique({ where: { id: assessmentId }, select: { title: true, status: true, jobRole: { select: { name: true } } } }),
    prisma.drive.findUnique({
      where: { id: driveId },
      select: {
        name: true,
        status: true,
        assessmentId: true,
        _count: { select: { candidates: true } },
        roles: { select: { id: true, title: true, assessmentId: true, _count: { select: { candidates: true } } } },
      },
    }),
  ]);
  if (!paper) return { error: "This test paper no longer exists." };
  if (!drive || drive.status === "ARCHIVED") return { error: "This drive no longer exists." };
  if (paper.status !== "PUBLISHED" && paper.status !== "ACTIVE")
    return { error: "Publish this test paper first (open it and click Publish), then add it to a drive." };
  if (drive.assessmentId === assessmentId || drive.roles.some((r) => r.assessmentId === assessmentId))
    return { error: `“${paper.title}” is already in “${drive.name}”.` };
  if (!drive.roles.length && drive.assessmentId && drive._count.candidates > 0)
    return { error: `“${drive.name}” runs one common test and students have already registered, so a job role cannot be added now.` };

  const title = (paper.jobRole?.name ?? paper.title).slice(0, 120);
  const same = drive.roles.find((r) => r.title.trim().toLowerCase() === title.toLowerCase());
  let message: string;
  if (same) {
    if (same._count.candidates > 0)
      return { error: `“${drive.name}” already has a “${same.title}” role with registered students, so its test cannot be replaced.` };
    await prisma.driveRole.update({ where: { id: same.id }, data: { assessmentId } });
    message = `“${same.title}” in “${drive.name}” now uses “${paper.title}”.`;
  } else {
    await prisma.driveRole.create({ data: { driveId, title, assessmentId, order: drive.roles.length } });
    message = `Added to “${drive.name}” as the “${title}” role.`;
  }
  await audit({ type: "STAFF", id: user.id }, "drive.paper_added", { type: "Drive", id: driveId }, { assessmentId, title });
  revalidatePath("/console/assessments");
  revalidatePath(`/console/drives/${driveId}`);
  revalidatePath("/console/drives");
  revalidatePath("/");
  return { ok: true, message };
}
