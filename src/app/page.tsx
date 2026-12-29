import Link from "next/link";

import {
  ArrowRight,
  CalendarDays,
  Clock,
  Laptop,
  ShieldCheck,
  UserCheck,
  Wifi,
} from "lucide-react";

import type { Prisma } from "@prisma/client";

import { prisma } from "@/lib/db";

import { getSettings } from "@/lib/settings";

import { PUBLIC_CONTAINER, PublicShell } from "@/components/public-shell";

import { formatDateTime } from "@/lib/utils";

import { htmlToText } from "@/lib/rich-html";

import { Pagination, pageOf } from "@/components/pagination";

import { SearchBar } from "@/components/search-bar";

import { DriveFilters } from "./drive-filters";

import { DEFAULT_SIZE, SIZES, SORTS } from "./drive-list-options";

export const dynamic = "force-dynamic";

const LIVE = ["PUBLISHED", "ACTIVE"] as ("PUBLISHED" | "ACTIVE")[];

const STEPS = [
  {
    title: "Register for your drive",

    text: "Fill in your college details. You get a Candidate ID by e-mail.",
  },

  {
    title: "Take the online test",

    text: "One attempt, timed by the server. Answers save as you go.",
  },

  {
    title: "HR reviews the results",

    text: "Shortlisted candidates are contacted by the recruitment team.",
  },
];

const CHECKLIST = [
  {
    icon: Laptop,

    title: "Use a laptop or desktop",

    text: "A current Chrome, Edge, Firefox or Safari works best.",
  },

  {
    icon: Wifi,

    title: "Keep a stable connection",

    text: "Answers are saved automatically if the network drops.",
  },

  {
    icon: Clock,

    title: "Set aside the full time",

    text: "The timer starts when you begin and never pauses.",
  },

  {
    icon: ShieldCheck,

    title: "Stay on the test page",

    text: "Leaving the window is recorded and can submit the test.",
  },
];

/** "Closes today", "Closes in 3 days" … for the drives table. */

function closesIn(end: Date | null, now: Date) {
  if (!end) return "Open until further notice";

  const days = Math.ceil((end.getTime() - now.getTime()) / 86_400_000);

  if (days <= 1) return "Closes today";

  if (days <= 31) return `Closes in ${days} days`;

  return null;
}

type SP = {
  q?: string;

  page?: string;

  role?: string;

  sort?: string;

  size?: string;

  soon?: string;
};

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<SP>;
}) {
  const now = new Date();

  const settings = await getSettings();

  const sp = await searchParams;

  const q = (sp.q ?? "").trim().slice(0, 100);

  const page = pageOf(sp.page);

  const size = (SIZES as readonly number[]).includes(Number(sp.size))
    ? Number(sp.size)
    : DEFAULT_SIZE;

  const sort = SORTS.some((x) => x.value === sp.sort)
    ? (sp.sort as string)
    : "closing";

  const role = (sp.role ?? "").trim().slice(0, 120);

  const soon = sp.soon === "1";

  const weekAhead = new Date(now.getTime() + 7 * 86_400_000);

  const openConditions: Prisma.DriveWhereInput[] = [
    { status: "OPEN" },

    { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },

    {
      OR: [
        { assessment: { status: { in: LIVE } } },

        { roles: { some: { assessment: { status: { in: LIVE } } } } },
      ],
    },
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

                {
                  roles: {
                    some: {
                      title: { contains: q, mode: "insensitive" as const },
                    },
                  },
                },
              ],
            },
          ]
        : []),

      ...(role
        ? [
            {
              roles: {
                some: {
                  title: { equals: role, mode: "insensitive" as const },

                  assessment: { status: { in: LIVE } },
                },
              },
            },
          ]
        : []),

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

        roles: {
          where: { assessment: { status: { in: LIVE } } },

          orderBy: { order: "asc" },

          select: {
            title: true,

            assessment: { select: { durationMinutes: true } },
          },
        },
      },
    }),

    prisma.drive.count({ where }),

    filtered
      ? prisma.drive.count({ where: { AND: openConditions } })
      : Promise.resolve(null),

    // Role filter options: the 40 job roles with the most open drives

    prisma.driveRole.groupBy({
      by: ["title"],

      where: {
        assessment: { status: { in: LIVE } },

        drive: { AND: openConditions },
      },

      _count: { _all: true },

      orderBy: { _count: { title: "desc" } },

      take: 40,
    }),
  ]);

  const roleOptions = roleGroups.map((g) => ({
    title: g.title,

    count: g._count._all,
  }));

  if (
    role &&
    !roleOptions.some((r) => r.title.toLowerCase() === role.toLowerCase())
  )
    roleOptions.unshift({ title: role, count: total });

  const liveCount = openTotal ?? total;

  const rows = drives.map((d) => {
    const mins = d.roles.length
      ? d.roles.map((r) => r.assessment.durationMinutes)
      : d.assessment
        ? [d.assessment.durationMinutes]
        : [];

    const lo = mins.length ? Math.min(...mins) : null;

    const hi = mins.length ? Math.max(...mins) : null;

    return {
      code: d.code,

      name: d.name,

      description: htmlToText(d.description),

      roles: d.roles.map((r) => r.title),

      duration: lo == null ? "—" : lo === hi ? `${lo} min` : `${lo}–${hi} min`,

      closesOn: d.endsAt ? formatDateTime(d.endsAt) : null,

      closesHint: closesIn(d.endsAt, now),

      urgent: !!d.endsAt && d.endsAt.getTime() - now.getTime() < 3 * 86_400_000,
    };
  });

  return (
    <PublicShell dark>
      {/* Hero: compact, so the drives list is visible without a long scroll */}
      <section className="border-b border-brand-300/30 bg-ink bg-[radial-gradient(55%_90%_at_90%_0%,rgba(227,205,166,0.10),transparent_70%)] text-white">
        <div
          className={`${PUBLIC_CONTAINER} grid gap-8 py-10 sm:py-12 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-center lg:gap-12 lg:py-14`}
        >
          <div className="min-w-0">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-medium text-slate-300 sm:text-sm">
              <span
                className={`h-2 w-2 rounded-full ${liveCount > 0 ? "bg-emerald-400" : "bg-slate-500"}`}
                aria-hidden
              />

              {liveCount === 0
                ? "No drives open right now"
                : liveCount === 1
                  ? "1 drive open for registration"
                  : `${liveCount.toLocaleString("en-IN")} drives open for registration`}
            </p>
            <h1 className="mt-5 max-w-2xl text-balance text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-[2.6rem]">
              Campus recruitment at {settings.companyName}
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Find your college’s drive below, register with your details and
              take the online assessment. Each candidate gets one attempt.
            </p>
            <Link
              href="/#drives"
              className="bg-gold-gradient group mt-7 inline-flex h-11 items-center gap-2 rounded-lg px-5 text-sm font-semibold text-ink shadow-sm transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
            >
              Find your drive
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                aria-hidden
              />
            </Link>
          </div>

          {/* How it works — a real sequence, so it is numbered */}
          <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.04] p-5 sm:p-6">
            <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-400">
              How it works
            </h2>
            <ol className="relative mt-5 space-y-5">
              <span
                className="absolute bottom-4 left-[15px] top-4 w-px bg-white/10"
                aria-hidden
              />

              {STEPS.map((st, i) => (
                <li key={st.title} className="relative flex gap-4">
                  <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-full border border-brand-300/50 bg-ink text-sm font-semibold tabular-nums text-brand-300">
                    {i + 1}
                  </span>
                  <span className="min-w-0 pt-0.5">
                    <span className="block text-[15px] font-semibold text-white">
                      {st.title}
                    </span>
                    <span className="mt-0.5 block text-sm leading-relaxed text-slate-300">
                      {st.text}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <div className={`${PUBLIC_CONTAINER} space-y-16 py-14 sm:py-16`}>
        {/* Open drives */}
        <section
          id="drives"
          aria-labelledby="drives-title"
          className="scroll-mt-24"
        >
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2
                id="drives-title"
                className="text-2xl font-semibold tracking-tight text-ink"
              >
                Open drives
              </h2>
              <p className="mt-1 text-stone-600">
                {filtered
                  ? `${total.toLocaleString("en-IN")} of ${liveCount.toLocaleString("en-IN")} open drives match your filters.`
                  : `${total.toLocaleString("en-IN")} drive${total === 1 ? "" : "s"} accepting registrations. Find your college’s drive to register.`}
              </p>
            </div>

            {filtered && (
              <Link
                href="/#drives"
                scroll={false}
                className="text-sm font-medium text-brand-800 underline decoration-brand-600/50 underline-offset-4 hover:text-brand-900"
              >
                Clear all filters
              </Link>
            )}
          </div>

          {/* overflow-clip keeps the rounded corners without breaking the sticky table heading */}
          <div className="overflow-clip rounded-2xl border border-[#e6d9bf] bg-[#fffcf6] shadow-[0_1px_2px_rgba(95,77,49,0.06),0_16px_40px_-28px_rgba(95,77,49,0.35)]">
            <div className="flex flex-col gap-2 border-b border-[#e6d9bf] p-3 sm:gap-3 sm:p-4 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
              <div className="w-full xl:max-w-md">
                <SearchBar
                  placeholder="Search drive, code, college or role"
                  value={q}
                />
              </div>
              <DriveFilters
                roles={roleOptions}
                role={role}
                sort={sort}
                size={size}
                soon={soon}
              />
            </div>

            {rows.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="font-medium text-ink">
                  {filtered
                    ? "No open drive matches these filters"
                    : "No drives are open right now"}
                </p>
                <p className="mx-auto mt-1 max-w-md text-sm text-stone-600">
                  {filtered
                    ? "Check the spelling, remove a filter, or use the exact link your placement cell shared."
                    : "If your placement cell shared a direct link, open that link to register."}
                </p>

                {filtered && (
                  <Link
                    href="/#drives"
                    className="mt-4 inline-flex text-sm font-medium text-brand-800 underline underline-offset-4"
                  >
                    Clear all filters
                  </Link>
                )}
              </div>
            ) : (
              <>
                {/* Phones and tablets: one card per drive */}
                <ul className="space-y-3 bg-[#f8f1e3]/60 p-3 sm:p-4 lg:hidden">
                  {rows.map((r) => (
                    <li key={r.code}>
                      <Link
                        href={`/drive/${r.code}`}
                        className="group relative block overflow-hidden rounded-xl border border-[#e6d9bf] bg-[#fffdf9] p-4 shadow-[0_1px_2px_rgba(95,77,49,0.06)] transition-colors active:bg-brand-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600"
                      >
                        <span
                          aria-hidden
                          className="bg-gold-gradient absolute inset-y-0 left-0 w-1 opacity-0 transition-opacity group-hover:opacity-100 group-active:opacity-100"
                        />
                        <div className="flex items-start justify-between gap-3">
                          <p className="min-w-0 font-semibold leading-snug text-ink">
                            {r.name}
                          </p>

                          {r.urgent && (
                            <span className="shrink-0 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                              Closing soon
                            </span>
                          )}
                        </div>
                        <RoleChips roles={r.roles} className="mt-2.5" />
                        <dl className="mt-3 grid grid-cols-2 overflow-hidden rounded-lg border border-[#efe5d1] text-xs">
                          <div className="border-r border-[#efe5d1] px-3 py-2">
                            <dt className="flex items-center gap-1.5 text-stone-500">
                              <Clock
                                className="h-3.5 w-3.5 text-brand-700"
                                aria-hidden
                              />{" "}
                              Test time
                            </dt>
                            <dd className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
                              {r.duration}
                            </dd>
                          </div>
                          <div className="px-3 py-2">
                            <dt className="flex items-center gap-1.5 text-stone-500">
                              <CalendarDays
                                className="h-3.5 w-3.5 text-brand-700"
                                aria-hidden
                              />{" "}
                              Closes
                            </dt>
                            <dd
                              className={`mt-0.5 text-sm font-semibold ${r.urgent ? "text-amber-700" : "text-ink"}`}
                            >
                              {r.closesHint
                                ? r.closesHint.replace(
                                    /^Closes (\w)/,

                                    (_, c: string) => c.toUpperCase(),
                                  )
                                : (r.closesOn ?? "No end date")}
                            </dd>
                          </div>
                        </dl>
                        <span className="mt-3 inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-ink text-sm font-semibold text-brand-300">
                          Register
                          <ArrowRight
                            className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                            aria-hidden
                          />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>

                {/* Desktop */}
                <table className="hidden w-full text-left text-sm lg:table">
                  <thead>
                    <tr className="text-xs font-semibold text-brand-300 [&>th:not(:last-child)]:border-r [&>th:not(:last-child)]:border-r-white/10 [&>th]:sticky [&>th]:top-16 [&>th]:z-10 [&>th]:bg-ink">
                      <th scope="col" className="w-[38%] px-6 py-3 font-medium">
                        Drive
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Job roles
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Test time
                      </th>
                      <th scope="col" className="px-4 py-3 font-medium">
                        Registration closes
                      </th>
                      <th scope="col" className="px-6 py-3">
                        <span className="sr-only">Action</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efe5d1]">
                    {rows.map((r) => (
                      <tr
                        key={r.code}
                        className="align-top transition-colors hover:bg-brand-50 [&>td:not(:last-child)]:border-r [&>td]:border-[#efe5d1]"
                      >
                        <td className="px-6 py-4">
                          <Link
                            href={`/drive/${r.code}`}
                            className="font-semibold text-ink transition-colors hover:text-brand-800"
                          >
                            {r.name}
                          </Link>

                          {r.description && (
                            <p className="mt-1 line-clamp-2 max-w-prose text-sm leading-relaxed text-stone-600">
                              {r.description}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          <RoleChips roles={r.roles} />
                        </td>
                        <td className="whitespace-nowrap px-4 py-4 font-medium tabular-nums text-stone-800">
                          {r.duration}
                        </td>
                        <td className="whitespace-nowrap px-4 py-4">
                          <span className="block text-stone-800">
                            {r.closesOn ?? "No end date"}
                          </span>

                          {r.closesHint && r.closesOn && (
                            <span
                              className={`mt-0.5 block text-xs ${r.urgent ? "font-medium text-amber-700" : "text-stone-500"}`}
                            >
                              {r.closesHint}
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <Link
                            href={`/drive/${r.code}`}
                            className="group/btn inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg bg-ink px-4 text-sm font-semibold text-brand-300 transition hover:bg-[#1f1d1a] hover:text-brand-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
                          >
                            Register
                            <ArrowRight
                              className="h-4 w-4 transition-transform group-hover/btn:translate-x-0.5 motion-reduce:transition-none"
                              aria-hidden
                            />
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
                dark
                alwaysShowControls
                page={page}
                pageSize={size}
                total={total}
                params={{
                  q: q || undefined,

                  role: role || undefined,

                  sort: sort === "closing" ? undefined : sort,

                  size: size === DEFAULT_SIZE ? undefined : String(size),

                  soon: soon ? "1" : undefined,
                }}
              />
            )}
          </div>
        </section>

        {/* Before you start */}
        <section aria-labelledby="ready-title">
          <div className="max-w-2xl">
            <h2
              id="ready-title"
              className="text-2xl font-semibold tracking-tight text-ink"
            >
              Before you start the test
            </h2>
            <p className="mt-2 text-stone-600">
              Four things that make the attempt go smoothly.
            </p>
          </div>

          {/* 1px gaps on a gold-tinted grid draw clean dividers at every breakpoint.

              The cells stay still; only their content rises in, so borders never shift.

              overflow-clip (not hidden) so the scroll animation tracks the page. */}
          <ul className="mt-6 grid grid-cols-2 gap-px overflow-clip rounded-2xl border border-[#e6d9bf] bg-[#e6d9bf] lg:grid-cols-4">
            {CHECKLIST.map((c, i) => (
              <li
                key={c.title}
                className="group relative bg-[#fffcf6] p-4 transition-colors duration-200 hover:bg-brand-50 sm:p-7"
              >
                {/* Gold rule slides in on hover */}
                <span
                  aria-hidden
                  className="bg-gold-gradient absolute inset-x-0 top-0 h-0.5 origin-left scale-x-0 transition-transform duration-300 ease-out group-hover:scale-x-100 group-active:scale-x-100 motion-reduce:transition-none"
                />
                <div
                  style={{ "--reveal-i": i } as React.CSSProperties}
                  className="reveal-up"
                >
                  <span className="icon-glint relative grid h-9 w-9 place-items-center overflow-hidden rounded-lg border border-brand-300 bg-brand-50 text-brand-700 transition-[color,background-color,border-color,transform] duration-300 group-hover:-translate-y-0.5 group-hover:border-ink group-hover:bg-ink group-hover:text-brand-300 group-active:border-ink group-active:bg-ink group-active:text-brand-300 motion-reduce:transform-none sm:h-11 sm:w-11">
                    <c.icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden />
                  </span>
                  <p className="mt-3 text-sm font-semibold leading-snug text-ink sm:mt-5 sm:text-base">
                    {c.title}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-stone-600 sm:mt-1.5 sm:text-sm">
                    {c.text}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <p className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#e6d9bf] bg-[#fffcf6] px-4 py-3 text-sm leading-relaxed text-stone-600">
            <UserCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-brand-700"
              aria-hidden
            />
            <span>
              Your answers are evaluated with answer keys and rubrics; final
              decisions are made by HR.{" "}
              <Link
                href="/privacy"
                className="font-medium text-brand-800 underline decoration-brand-600/50 underline-offset-4 hover:text-brand-900"
              >
                Privacy notice
              </Link>
            </span>
          </p>
        </section>

        {/* For placement cells: one compact black & gold band (same text sizes as the hero) */}

        {settings.campusRequestsEnabled && (
          <section
            aria-labelledby="campus-title"
            className="relative overflow-hidden rounded-2xl border border-brand-300/20 bg-ink bg-[radial-gradient(60%_140%_at_100%_0%,rgba(227,205,166,0.16),transparent_70%)] px-5 py-7 text-white shadow-[0_24px_48px_-28px_rgba(11,11,12,0.55)] sm:px-8 sm:py-8"
          >
            <span
              className="bg-gold-gradient absolute inset-x-0 top-0 h-[3px]"
              aria-hidden
            />
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between lg:gap-10">
              <div className="min-w-0 max-w-2xl">
                <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-400">
                  For placement cells
                </p>
                <h2
                  id="campus-title"
                  className="mt-2 text-xl font-bold tracking-tight sm:text-2xl"
                >
                  Hiring from your campus?
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-300 sm:text-base">
                  Invite {settings.companyName} for an on-campus or online
                  drive. Share your batch details and our recruitment team will
                  call you within two working days.
                </p>
              </div>
              <Link
                href="/campus-drive-request"
                className="bg-gold-gradient group inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold text-ink shadow-sm transition hover:brightness-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 focus-visible:ring-offset-2 focus-visible:ring-offset-ink sm:w-fit"
              >
                Request a campus drive
                <ArrowRight
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                  aria-hidden
                />
              </Link>
            </div>
          </section>
        )}
      </div>
    </PublicShell>
  );
}

function RoleChips({
  roles,

  className = "",
}: {
  roles: string[];

  className?: string;
}) {
  if (!roles.length)
    return <span className="text-sm text-stone-600">Common test</span>;

  const shown = roles.slice(0, 3);

  return (
    <ul className={`flex max-w-md flex-wrap gap-1.5 ${className}`}>
      {shown.map((r) => (
        <li
          key={r}
          className="rounded-md border border-[#e6d9bf] bg-brand-50 px-2 py-0.5 text-xs font-medium text-stone-700"
        >
          {r}
        </li>
      ))}

      {roles.length > 3 && (
        <li
          className="rounded-md px-1.5 py-0.5 text-xs font-medium text-stone-500"
          title={roles.slice(3).join(", ")}
        >
          +{roles.length - 3} more
        </li>
      )}
    </ul>
  );
}
