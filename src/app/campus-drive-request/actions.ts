"use server";

import { createHash } from "node:crypto";
import { prisma } from "@/lib/db";
import { clientIp } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { getSettings } from "@/lib/settings";
import { validateCampusRequest, type CampusField } from "@/lib/campus-request";
import { queueCampusRequestMail } from "@/lib/mail/notify";

export type CampusFormState = {
  ok?: boolean;
  error?: string;
  fields?: Partial<Record<CampusField, string>>;
  reference?: string;
  values?: Record<string, string>;
};

/** Public: a college placement coordinator asks for a campus drive. */
export async function submitCampusRequest(_: CampusFormState, fd: FormData): Promise<CampusFormState> {
  const raw = Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));
  const keep = { ...raw };
  delete keep.company_fax;

  // Bots fill every field — real people never see this one.
  if (raw.company_fax) return { ok: true, reference: "RECEIVED" };

  const s = await getSettings();
  if (!s.campusRequestsEnabled) return { error: "Campus drive requests are not being accepted right now.", values: keep };

  const { data, errors } = validateCampusRequest(raw);
  if (!data) return { error: "Please fix the highlighted fields.", fields: errors, values: keep };

  const ip = (await clientIp()) ?? "unknown";
  const ipHash = createHash("sha256").update(`${ip}|${process.env.SESSION_SECRET ?? "campus"}`).digest("hex").slice(0, 32);
  const hourAgo = new Date(Date.now() - 3600_000);
  const [fromIp, sameEmail, sameCollege] = await Promise.all([
    prisma.campusRequest.count({ where: { ipHash, createdAt: { gte: hourAgo } } }),
    prisma.campusRequest.findFirst({ where: { email: { equals: data.email, mode: "insensitive" }, createdAt: { gte: new Date(Date.now() - 24 * 3600_000) } }, select: { id: true } }),
    // Same college in the same city with a request still open — "Quantum", "QUANTUM" and "qUantum" are the same college.
    prisma.campusRequest.findFirst({
      where: {
        collegeName: { equals: data.collegeName, mode: "insensitive" },
        city: { equals: data.city, mode: "insensitive" },
        status: { in: ["NEW", "CONTACTED", "SCHEDULED"] },
      },
      orderBy: { createdAt: "desc" },
      select: { id: true, collegeName: true },
    }),
  ]);
  if (fromIp >= 5) return { error: "Too many requests from this network. Please try again in an hour or e-mail the recruitment team.", values: keep };
  if (sameCollege && !sameEmail) {
    const ref = sameCollege.id.slice(-6).toUpperCase();
    return {
      error: `A campus drive request for ${sameCollege.collegeName}, ${data.city} is already with our team (reference ${ref}). We will contact the coordinator who sent it — to add details, reply to that confirmation e-mail.`,
      fields: { collegeName: `${sameCollege.collegeName} already has an open request (ref ${ref}).` },
      values: keep,
    };
  }
  if (sameEmail)
    return {
      ok: true,
      reference: sameEmail.id.slice(-6).toUpperCase(),
      error: undefined,
    };

  const created = await prisma.campusRequest.create({ data: { ...data, ipHash }, select: { id: true } });
  await audit({ type: "SYSTEM" }, "campus_request.created", { type: "CampusRequest", id: created.id }, { college: data.collegeName });
  await queueCampusRequestMail(created.id);
  return { ok: true, reference: created.id.slice(-6).toUpperCase() };
}
