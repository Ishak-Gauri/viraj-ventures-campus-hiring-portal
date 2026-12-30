import "server-only";
import { notFound, redirect } from "next/navigation";
import { prisma } from "./db";
import { assessmentSlugBase } from "./slug";

/** A free slug for this test paper ("sales-manager-assessment", "…-v2", then "-2", "-3" if taken). */
export async function uniqueAssessmentSlug(title: string, version: number, selfId?: string): Promise<string> {
  const base = assessmentSlugBase(title, version);
  for (let n = 1; n < 200; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const taken = await prisma.assessment.findUnique({ where: { slug }, select: { id: true } });
    if (!taken || taken.id === selfId) return slug;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/**
 * The [id] part of /console/assessments/[id]/… may be the readable slug or the old id.
 * Slug → returns the test paper's id. Old id (old links, redirects after saving) → sends the browser
 * to the readable address, giving the paper a slug first if it has none yet.
 * `rest` is the part of the address after the id, e.g. "/edit" or "/pool/abc".
 */
export async function assessmentIdFromParam(param: string, rest = ""): Promise<string> {
  const key = decodeURIComponent(param);
  const bySlug = await prisma.assessment.findUnique({ where: { slug: key }, select: { id: true } });
  if (bySlug) return bySlug.id;
  const a = await prisma.assessment.findUnique({ where: { id: key }, select: { id: true, slug: true, title: true, version: true } });
  if (!a) notFound();
  let slug = a.slug;
  if (!slug) {
    slug = await uniqueAssessmentSlug(a.title, a.version, a.id);
    try {
      await prisma.assessment.update({ where: { id: a.id }, data: { slug } });
    } catch {
      return a.id; // someone took the slug this instant: just show the page at the id address
    }
  }
  redirect(`/console/assessments/${slug}${rest}`);
}
