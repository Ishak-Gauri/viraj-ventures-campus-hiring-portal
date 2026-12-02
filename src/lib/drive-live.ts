const LIVE = ["PUBLISHED", "ACTIVE"];

export const assessmentLive = (a: { status: string } | null | undefined) => !!a && LIVE.includes(a.status);

/** A drive accepts candidates when Open, not past its close time, and has a published test (default or per role). */
export function driveLive(d: {
  status: string;
  endsAt: Date | null;
  assessment?: { status: string } | null;
  roles?: { assessment: { status: string } }[];
}) {
  if (d.status !== "OPEN") return false;
  if (d.endsAt && d.endsAt <= new Date()) return false;
  if (d.roles && d.roles.length) return d.roles.some((r) => assessmentLive(r.assessment));
  return assessmentLive(d.assessment);
}