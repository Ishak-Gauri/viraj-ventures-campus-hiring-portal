import Link from "next/link";
import { ArrowRight, CalendarDays, Clock, Laptop, Search, ShieldCheck, UserCheck, Wifi } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { PUBLIC_CONTAINER, PublicShell } from "@/components/public-shell";
import { formatDateTime } from "@/lib/utils";
import { Pagination, pageOf } from "@/components/pagination";
import { SearchBar } from "@/components/search-bar";
import { openDriveByCode } from "./actions";
import { DriveFilters } from "./drive-filters";
import { SIZES, SORTS } from "./drive-list-options";

export const dynamic = "force-dynamic";

const LIVE = ["PUBLISHED", "ACTIVE"] as ("PUBLISHED" | "ACTIVE")[];

const STEPS = [
  { title: "Register for your drive", text: "Fill in your college details. You get a Candidate ID by e-mail." },
  { title: "Take the online test", text: "One attempt, timed by the server. Answers save as you go." },
  { title: "HR reviews the results", text: "Shortlisted candidates are contacted by the recruitment team." },
];

const CHECKLIST = [
  { icon: Laptop, title: "Use a laptop or desktop", text: "A current Chrome, Edge, Firefox or Safari works best." },
  { icon: Wifi, title: "Keep a stable connection", text: "Answers are saved automatically if the network drops." },
  { icon: Clock, title: "Set aside the full time", text: "The timer starts when you begin and never pauses." },
  { icon: ShieldCheck, title: "Stay on the test page", text: "Leaving the window is recorded and can submit the test." },
];

/** "Closes today", "Closes in 3 days" … for the drives table. */
function closesIn(end: Date | null, now: Date) {
  if (!end) return "Open until further notice";
  const days = Math.ceil((end.getTime() - now.getTime()) / 86_400_000);
  if (days <= 1) return "Closes today";
  if (days <= 31) return `Closes in ${days} days`;
  return null;
}

type SP = { q?: string; page?: string; role?: string; sort?: string; size?: string; soon?: string };

export default async function HomePage({ searchParams }: { searchParams: Promise<SP> }) {
  const now = new Date();
  const settings = await getSettings();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = pageOf(sp.page);
  const size = (SIZES as readonly number[]).includes(Number(sp.size)) ? Number(sp.size) : 20;
  const sort = SORTS.some((x) => x.value === sp.sort) ? (sp.sort as string) : "closing";
  const role = (sp.role ?? "").trim().slice(0, 120);
  const soon = sp.soon === "1";
  const weekAhead = new Date(now.getTime() + 7 * 86_400_000);

  const openConditions: Prisma.DriveWhereInput[] = [
    { status: "OPEN" },
    { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
    { OR: [{ assessment: { status: { in: LIVE } } }, { roles: { some: { assessment: { status: { in: LIVE } } } } }] },
  ];
  const where: Prisma.DriveWhereInput = {
    AND: [
      ...openConditions,
      ...(q
        ? [
            {
              OR: [
                { name: { contains: q, mode: "insensitive" as const } },
                { code: { contains: q.toLowerCase() } },
                { description: { contains: q, mode: "insensitive" as const } },
                { colleges: { has: q } },
                { roles: { some: { title: { contains: q, mode: "insensitive" as const } } } },
              ],
            },
          ]
        : []),
      ...(role ? [{ roles: { some: { title: { equals: role, mode: "insensitive" as const }, assessment: { status: { in: LIVE } } } } }] : []),
      ...(soon ? [{ endsAt: { not: null, lte: weekAhead } }] : []),
    ],
  };
  const orderBy: Prisma.DriveOrderByWithRelationInput[] =
    sort === "newest"
      ? [{ createdAt: "desc" }]
      : sort === "name"
        ? [{ name: "asc" }]
        : [{ endsAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }];
  const filtered = !!(q || role || soon);

  const [drives, total, openTotal, roleGroups] = await Promise.all([
    prisma.drive.findMany({
      where,
      orderBy,
      skip: (page - 1) * size,
      take: size,
      select: {
        code: true,
        name: true,
        description: true,
        endsAt: true,
        assessment: { select: { durationMinutes: true } },
        roles: { where: { assessment: { status: { in: LIVE } } }, orderBy: { order: "asc" }, select: { title: true, assessment: { select: { durationMinutes: true } } } },
      },
    }),
    prisma.drive.count({ where }),
    filtered ? prisma.drive.count({ where: { AND: openConditions } }) : Promise.resolve(null),
    // Role filter options: the 40 job roles with the most open drives
    prisma.driveRole.groupBy({
      by: ["title"],
      where: { assessment: { status: { in: LIVE } }, drive: { AND: openConditions } },
      _count: { _all: true },
      orderBy: { _count: { title: "desc" } },
      take: 40,
    }),
  ]);
  const roleOptions = roleGroups.map((g) => ({ title: g.title, count: g._count._all }));
  if (role && !roleOptions.some((r) => r.title.toLowerCase() === role.toLowerCase())) roleOptions.unshift({ title: role, count: total });
  const liveCount = openTotal ?? total;

  const rows = drives.map((d) => {
    const mins = d.roles.length ? d.roles.map((r) => r.assessment.durationMinutes) : d.assessment ? [d.assessment.durationMinutes] : [];
    const lo = mins.length ? Math.min(...mins) : null;
    const hi = mins.length ? Math.max(...mins) : null;
    return {
      code: d.code,
      name: d.name,
      description: d.description,
      roles: d.roles.map((r) => r.title),
      duration: lo == null ? "—" : lo === hi ? `${lo} min` : `${lo}–${hi} min`,
      closesOn: d.endsAt ? formatDateTime(d.endsAt) : null,
      closesHint: closesIn(d.endsAt, now),
      urgent: !!d.endsAt && d.endsAt.getTime() - now.getTime() < 3 * 86_400_000,
    };
  });

  return (
    <PublicShell>
      {/* Hero: the one thing a candidate came to do — open their drive */}
      <section className="border-b border-white/[0.08] bg-ink text-white">
        <div className={`${PUBLIC_CONTAINER} grid gap-12 py-14 sm:py-16 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-center lg:gap-16 lg:py-20`}>
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-sm text-slate-300">
              <span className={`h-2 w-2 rounded-full ${liveCount > 0 ? "bg-emerald-400" : "bg-slate-500"}`} aria-hidden />
              {liveCount === 0 ? "No drives open right now" : liveCount === 1 ? "1 drive open for registration" : `${liveCount} drives open for registration`}
            </p>
            <h1 className="mt-6 max-w-2xl text-[2.25rem] font-semibold leading-[1.1] tracking-[-0.025em] sm:text-5xl">
              Campus recruitment at {settings.companyName}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-400 sm:text-lg">
              Register with the link from your placement cell and take the online assessment. Each candidate gets one attempt.
            </p>

            <form action={openDriveByCode} className="mt-8 max-w-xl">
              <label htmlFor="drive-code" className="text-sm font-medium text-slate-200">
                Have a drive code or link?
              </label>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                <div className="relative min-w-0 flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" aria-hidden />
                  <input
                    id="drive-code"
                    name="code"
                    required
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="e.g. demo-drive"
                    className="h-12 w-full rounded-lg border border-white/15 bg-white/[0.06] pl-10 pr-3 text-base text-white placeholder:text-slate-500 focus:border-brand-300 focus:bg-white/[0.08] focus:outline-none focus:ring-2 focus:ring-brand-300/40"
                  />
                </div>
                <button
                  type="submit"
                  className="bg-gold-gradient inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-lg px-6 text-sm font-semibold text-ink transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
                >
                  Open drive
                </button>
              </div>
              <p className="mt-3 text-sm text-slate-500">
                No code?{" "}
                <a href="#drives" className="font-medium text-slate-300 underline decoration-slate-600 underline-offset-4 hover:text-white">
                  Browse open drives
                </a>
              </p>
            </form>
          </div>

          {/* How it works — a real sequence, so it is numbered */}
          <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
            <h2 className="text-sm font-semibold text-white">How it works</h2>
            <ol className="relative mt-6 space-y-7">
              <span className="absolute bottom-3 left-[15px] top-3 w-px bg-white/10" aria-hidden />
              {STEPS.map((st, i) => (
                <li key={st.title} className="relative flex gap-4">
                  <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full border border-brand-300/50 bg-ink text-sm font-semibold tabular-nums text-brand-300">
                    {i + 1}
                  </span>
                  <span className="min-w-0 pt-1">
                    <span className="block font-medium text-white">{st.title}</span>
                    <span className="mt-1 block text-sm leading-relaxed text-slate-400">{st.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <div className={`${PUBLIC_CONTAINER} space-y-16 py-14 sm:py-16`}>
        {/* Open drives */}
        <section id="drives" aria-labelledby="drives-title" className="scroll-mt-24">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="drives-title" className="text-2xl font-semibold tracking-tight text-slate-900">
                Open drives
              </h2>
              <p className="mt-1 text-slate-600">
                {filtered
                  ? `${total.toLocaleString("en-IN")} of ${liveCount.toLocaleString("en-IN")} open drives match your filters.`
                  : `${total.toLocaleString("en-IN")} drive${total === 1 ? "" : "s"} accepting registrations. Find your college’s drive to register.`}
              </p>
            </div>
            {filtered && (
              <Link href="/#drives" scroll={false} className="text-sm font-medium text-slate-700 underline underline-offset-4 hover:text-slate-900">
                Clear all filters
              </Link>
            )}
          </div>

          {/* overflow-clip keeps the rounded corners without breaking the sticky table heading */}
          <div className="overflow-clip rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
              <div className="w-full xl:max-w-md">
                <SearchBar placeholder="Search drive, code, college or role" value={q} />
              </div>
              <DriveFilters roles={roleOptions} role={role} sort={sort} size={size} soon={soon} />
            </div>

            {rows.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="font-medium text-slate-900">{filtered ? "No open drive matches these filters" : "No drives are open right now"}</p>
                <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
                  {filtered
                    ? "Check the spelling, remove a filter, or use the exact link your placement cell shared."
                    : "If your placement cell shared a direct link, open that link to register."}
                </p>
                {filtered && (
                  <Link href="/#drives" className="mt-4 inline-flex text-sm font-medium text-slate-900 underline underline-offset-4">
                    Clear all filters
                  </Link>
                )}
              </div>
            ) : (
              <>
                {/* Phones and tablets */}
                <ul className="divide-y divide-slate-200 lg:hidden">
                  {rows.map((r) => (
                    <li key={r.code} className="px-5 py-5">
                      <Link href={`/drive/${r.code}`} className="group block focus-visible:outline-none">
                        <p className="font-semibold text-slate-900 group-hover:underline group-focus-visible:underline">{r.name}</p>
                        <RoleChips roles={r.roles} className="mt-2" />
                        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-slate-600">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="h-4 w-4 text-slate-400" aria-hidden /> {r.duration}
                          </span>
                          <span className={`inline-flex items-center gap-1.5 ${r.urgent ? "font-medium text-amber-700" : ""}`}>
                            <CalendarDays className="h-4 w-4 text-slate-400" aria-hidden /> {r.closesHint ?? `Closes ${r.closesOn}`}
                          </span>
                        </p>
                        <span className="mt-4 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-ink text-sm font-semibold text-white">
                          Register
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>

                {/* Desktop */}
                <table className="hidden w-full text-left text-sm lg:table">
                  <thead>
                    <tr className="text-xs font-medium text-slate-500 [&>th]:sticky [&>th]:top-16 [&>th]:z-10 [&>th]:border-b [&>th]:border-slate-200 [&>th]:bg-slate-50">
                      <th scope="col" className="w-[38%] px-6 py-3 font-medium">Drive</th>
                      <th scope="col" className="px-4 py-3 font-medium">Job roles</th>
                      <th scope="col" className="px-4 py-3 font-medium">Test time</th>
                      <th scope="col" className="px-4 py-3 font-medium">Registration closes</th>
                      <th scope="col" className="px-6 py-3"><span className="sr-only">Action</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r) => (
                      <tr key={r.code} className="align-top transition-colors hover:bg-slate-50/60">
                        <td className="px-6 py-4">
                          <Link href={`/drive/${r.code}`} className="font-semibold text-slate-900 hover:underline">
                            {r.name}
                          </Link>
                          {r.description && <p className="mt-1 line-clamp-2 max-w-prose text-sm leading-relaxed text-slate-500">{r.description}</p>}
                        </td>
                        <td className="px-4 py-4">
                          <RoleChips roles={r.roles} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 tabular-nums text-slate-700">{r.duration}</td>
                        <td className="whitespace-nowrap px-4 py-4">
                          <span className="block text-slate-700">{r.closesOn ?? "No end date"}</span>
                          {r.closesHint && r.closesOn && (
                            <span className={`mt-0.5 block text-xs ${r.urgent ? "font-medium text-amber-700" : "text-slate-500"}`}>{r.closesHint}</span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <Link
                            href={`/drive/${r.code}`}
                            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-ink px-4 text-sm font-semibold text-white transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2"
                          >
                            Register
                            <ArrowRight className="h-4 w-4" aria-hidden />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}
            {total > 0 && (
              <Pagination
                page={page}
                pageSize={size}
                total={total}
                params={{ q: q || undefined, role: role || undefined, sort: sort === "closing" ? undefined : sort, size: size === 20 ? undefined : String(size), soon: soon ? "1" : undefined }}
              />
            )}
          </div>
        </section>

        {/* Before you start */}
        <section aria-labelledby="ready-title">
          <div className="max-w-2xl">
            <h2 id="ready-title" className="text-2xl font-semibold tracking-tight text-slate-900">
              Before you start the test
            </h2>
            <p className="mt-2 text-slate-600">Four things that make the attempt go smoothly.</p>
          </div>
          {/* 1px gaps on a grey grid draw clean dividers at every breakpoint */}
          <div className="mt-6 grid gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">
            {CHECKLIST.map((c) => (
              <div key={c.title} className="bg-white p-6">
                <c.icon className="h-5 w-5 text-slate-900" aria-hidden />
                <p className="mt-4 font-medium text-slate-900">{c.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{c.text}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 flex items-center gap-2 text-sm text-slate-600">
            <UserCheck className="h-4 w-4 text-slate-400" aria-hidden />
            Your answers are evaluated with answer keys and rubrics; final decisions are made by HR.{" "}
            <Link href="/privacy" className="font-medium text-slate-900 underline underline-offset-4">
              Privacy notice
            </Link>
          </p>
        </section>

        {/* Help + colleges: one panel split in two, so neither side has empty space */}
        <section aria-label="Contact" className="grid overflow-hidden rounded-xl border border-slate-200 bg-white lg:grid-cols-2">
          <div className="p-6 sm:p-8">
            <h2 className="text-lg font-semibold tracking-tight text-slate-900">Questions about a drive?</h2>
            <p className="mt-1 text-sm text-slate-600">The recruitment team answers registration and test questions.</p>
            <dl className="mt-6 grid gap-5 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-slate-500">Contact</dt>
                <dd className="mt-0.5 font-medium text-slate-900">
                  {settings.supportName}
                  {settings.supportDesignation && <span className="block text-sm font-normal text-slate-500">{settings.supportDesignation}</span>}
                </dd>
              </div>
              {settings.supportHours && (
                <div>
                  <dt className="text-sm text-slate-500">Hours</dt>
                  <dd className="mt-0.5 font-medium text-slate-900">{settings.supportHours}</dd>
                </div>
              )}
              {settings.supportEmail && (
                <div className="min-w-0">
                  <dt className="text-sm text-slate-500">E-mail</dt>
                  <dd className="mt-0.5 break-all">
                    <a href={`mailto:${settings.supportEmail}`} className="font-medium text-slate-900 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-900">
                      {settings.supportEmail}
                    </a>
                  </dd>
                </div>
              )}
              {settings.supportPhone && (
                <div>
                  <dt className="text-sm text-slate-500">Phone</dt>
                  <dd className="mt-0.5">
                    <a href={`tel:${settings.supportPhone.replace(/\s/g, "")}`} className="font-medium tabular-nums text-slate-900 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-900">
                      {settings.supportPhone}
                    </a>
                  </dd>
                </div>
              )}
              {!settings.supportEmail && !settings.supportPhone && (
                <p className="text-sm text-slate-600 sm:col-span-2">Contact details will be shared by your placement cell.</p>
              )}
            </dl>
          </div>
          {settings.campusRequestsEnabled && (
            <div className="flex flex-col justify-between gap-6 bg-ink p-6 text-white sm:p-8">
              <div>
                <p className="text-sm font-medium text-brand-300">For placement cells</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight">Hiring from your campus?</h2>
                <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-400">
                  Invite {settings.companyName} for an on-campus or online drive. Share your batch details and our recruitment team will call you within two working days.
                </p>
              </div>
              <Link
                href="/campus-drive-request"
                className="bg-gold-gradient inline-flex h-11 w-fit items-center gap-2 rounded-lg px-5 text-sm font-semibold text-ink transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
              >
                Request a campus drive
              </Link>
            </div>
          )}
        </section>
      </div>
    </PublicShell>
  );
}

function RoleChips({ roles, className = "" }: { roles: string[]; className?: string }) {
  if (!roles.length) return <span className="text-sm text-slate-500">Common test</span>;
  const shown = roles.slice(0, 3);
  return (
    <ul className={`flex max-w-md flex-wrap gap-1.5 ${className}`}>
      {shown.map((r) => (
        <li key={r} className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
          {r}
        </li>
      ))}
      {roles.length > 3 && (
        <li className="rounded-md px-1.5 py-0.5 text-xs font-medium text-slate-500" title={roles.slice(3).join(", ")}>
          +{roles.length - 3} more
        </li>
      )}
    </ul>
  );
}
