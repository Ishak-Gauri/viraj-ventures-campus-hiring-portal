import Link from "next/link";
import fs from "node:fs";
import path from "node:path";
import {
  ArrowRight,
  BadgeCheck,
  BriefcaseBusiness,
  CalendarDays,
  Clock,
  Laptop,
  Lightbulb,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
  Wifi,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { BrandMark } from "@/components/public-shell";
import { formatDateTime } from "@/lib/utils";
import type { Prisma } from "@prisma/client";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination, pageOf } from "@/components/pagination";
import { SearchBar } from "@/components/search-bar";

export const dynamic = "force-dynamic";

/** Drop a real photo at public/images/hero-campus.jpg to replace the illustrated hero. */
const HERO_IMAGE = fs.existsSync(
  path.join(process.cwd(), "public", "images", "hero-campus.jpg"),
)
  ? "/images/hero-campus.jpg"
  : "/images/hero-building.svg";

const BEFORE_YOU_BEGIN = [
  {
    icon: Laptop,
    title: "Device",
    text: "Laptop or desktop with a current Chrome, Edge, Firefox or Safari.",
  },
  {
    icon: Wifi,
    title: "Stay on the page",
    text: "The test window is monitored. Switching tabs can submit your test automatically.",
  },
  {
    icon: Clock,
    title: "Timing",
    text: "The timer starts when you begin and does not pause.",
  },
  {
    icon: BadgeCheck,
    title: "Evaluation",
    text: "Answer keys and rubrics; final decisions are made by HR.",
  },
];

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const now = new Date();
  const settings = await getSettings();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const page = pageOf(sp.page);
  const PAGE_SIZE = 5;
  const LIVE = ["PUBLISHED", "ACTIVE"] as ("PUBLISHED" | "ACTIVE")[];

  const where: Prisma.DriveWhereInput = {
    status: "OPEN",
    AND: [
      { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
      {
        OR: [
          { assessment: { status: { in: LIVE } } },
          { roles: { some: { assessment: { status: { in: LIVE } } } } },
        ],
      },
      ...(q
        ? [
            {
              OR: [
                { name: { contains: q, mode: "insensitive" as const } },
                { code: { contains: q, mode: "insensitive" as const } },
                { description: { contains: q, mode: "insensitive" as const } },
                { colleges: { has: q } },
              ],
            },
          ]
        : []),
    ],
  };

  const [drives, total] = await Promise.all([
    prisma.drive.findMany({
      where,
      orderBy: [{ startsAt: "asc" }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        code: true,
        name: true,
        description: true,
        endsAt: true,
        assessment: {
          select: { durationMinutes: true, publishedSnapshot: true },
        },
        roles: {
          where: { assessment: { status: { in: LIVE } } },
          select: { title: true },
        },
      },
    }),
    prisma.drive.count({ where }),
  ]);

  const rows = drives.map((d) => {
    const duration = d.roles.length
      ? "By role"
      : d.assessment
        ? `${d.assessment.durationMinutes} min`
        : "—";

    const rolesOrQuestions = d.roles.length
      ? d.roles.map((r) => r.title).join(", ")
      : "—";

    const closes = d.endsAt ? formatDateTime(d.endsAt) : "No end date";

    return {
      code: d.code,
      name: d.name,
      description: d.description,
      duration,
      rolesOrQuestions,
      closes,
    };
  });

  return (
    <div className="relative flex min-h-dvh w-full max-w-full flex-col overflow-x-clip bg-[#faf7f1]">
      {/* Navbar — glossy black */}
      <header className="sticky top-0 z-40 w-full border-b border-white/10 bg-[linear-gradient(180deg,#26262b_0%,#0d0d0f_45%,#000_100%)] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_6px_24px_rgba(0,0,0,0.35)]">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.07] to-transparent"
          aria-hidden
        />
        <div className="relative mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between gap-2 px-4 sm:px-8 lg:px-10">
          <Link href="/" aria-label="Home" className="min-w-0 shrink">
            <BrandMark />
          </Link>
          <nav className="flex shrink-0 items-center gap-1 text-sm">
            <Link
              href="/help"
              className="rounded-md px-3 py-2 font-medium text-slate-200 transition hover:bg-white/10 hover:text-white"
            >
              Help
            </Link>
          </nav>
        </div>
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-brand-400/60 to-transparent"
          aria-hidden
        />
      </header>

      {/* Hero */}
      <section className="relative w-full overflow-hidden bg-ink">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={HERO_IMAGE}
          alt=""
          aria-hidden
          className="absolute inset-0 h-full w-full object-cover object-right"
        />
        <div
          className="absolute inset-0 bg-[linear-gradient(90deg,rgba(8,10,16,0.97)_0%,rgba(8,10,16,0.9)_38%,rgba(8,10,16,0.55)_62%,rgba(8,10,16,0.25)_100%)]"
          aria-hidden
        />
        <div className="relative mx-auto grid w-full max-w-[1440px] gap-8 px-4 py-10 sm:px-8 sm:py-12 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-center lg:gap-10 lg:px-10">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-400">
              Candidate portal
            </p>
            <h1 className="mt-3 break-words text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[2.6rem]">
              {settings.companyName} Campus Recruitment
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Register for your campus drive and complete the online assessment.
              Use the drive link shared by your placement cell. Each candidate
              gets one attempt.
            </p>
            <div
              className="bg-gold-gradient mt-6 h-[3px] w-16 rounded-full"
              aria-hidden
            />
          </div>

          <div className="min-w-0 rounded-2xl border border-white/15 bg-black/45 p-5 shadow-2xl shadow-black/40 backdrop-blur-md sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-brand-400">
              Contact recruitment team
            </p>
            {settings.supportEmail || settings.supportPhone ? (
              <ul className="mt-4 space-y-3 text-sm">
                <li className="flex items-center gap-3 text-white">
                  <UserRound
                    className="h-4 w-4 shrink-0 text-brand-400"
                    aria-hidden
                  />
                  <span className="min-w-0 break-words">
                    {settings.supportName}
                  </span>
                </li>
                {settings.supportEmail && (
                  <li>
                    <a
                      href={`mailto:${settings.supportEmail}`}
                      className="flex items-center gap-3 text-slate-200 hover:text-brand-300"
                    >
                      <Mail
                        className="h-4 w-4 shrink-0 text-brand-400"
                        aria-hidden
                      />
                      <span className="min-w-0 break-all">
                        {settings.supportEmail}
                      </span>
                    </a>
                  </li>
                )}
                {settings.supportPhone && (
                  <li>
                    <a
                      href={`tel:${settings.supportPhone.replace(/\s/g, "")}`}
                      className="flex items-center gap-3 text-slate-200 hover:text-brand-300"
                    >
                      <Phone
                        className="h-4 w-4 shrink-0 text-brand-400"
                        aria-hidden
                      />
                      <span className="min-w-0 break-words">
                        {settings.supportPhone}
                      </span>
                    </a>
                  </li>
                )}
              </ul>
            ) : (
              <p className="mt-4 text-sm text-slate-300">
                Contact details will be shared by your placement cell.
              </p>
            )}
          </div>
        </div>
      </section>

      <main className="relative isolate mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-4 py-8 sm:px-8 sm:py-10 lg:px-10">
        {/* Soft gold glow, clipped to the main area so it never adds page height */}
        <div
          className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
          aria-hidden
        >
          <div className="absolute -left-40 top-0 h-[30rem] w-[30rem] rounded-full bg-brand-200/25 blur-3xl" />
          <div className="absolute -right-40 bottom-0 h-[26rem] w-[26rem] rounded-full bg-brand-300/20 blur-3xl" />
        </div>
        {/* Open drives */}
        <section
          aria-labelledby="drives-title"
          id="drives"
          className="w-full min-w-0 scroll-mt-20"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-4">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand-100/80 text-brand-700 ring-1 ring-brand-200">
                <BriefcaseBusiness className="h-6 w-6" aria-hidden />
              </span>
              <div className="min-w-0">
                <h2
                  id="drives-title"
                  className="text-xl font-semibold text-slate-900"
                >
                  Open recruitment drives
                </h2>
                <p className="mt-0.5 text-sm text-slate-500">
                  Search by drive name, code or college.
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-white px-4 py-1.5 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-slate-200">
              {total} open
            </span>
          </div>

          <div className="mt-5 w-full min-w-0 max-w-xl [&_input]:h-11 [&_input]:rounded-full [&_input]:shadow-sm">
            <SearchBar
              placeholder="Search drives, e.g. IIT Roorkee"
              value={q}
            />
          </div>

          <div className="relative mt-4 w-full min-w-0 max-w-full overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.06)]">
            {rows.length === 0 ? (
              <p className="px-4 py-12 text-center text-sm text-slate-500 sm:px-6">
                {q
                  ? `No open drive matches “${q}”.`
                  : "No drives are open right now. If your college shared a direct link, please use that link."}
              </p>
            ) : (
              <>
                {/* Mobile + tablet: cards */}
                <ul className="divide-y divide-slate-200 lg:hidden">
                  {rows.map((r) => (
                    <li key={r.code} className="min-w-0 p-4 sm:p-5">
                      <p className="break-words font-semibold text-slate-900">
                        {r.name}
                      </p>
                      {r.description && (
                        <p className="mt-1 break-words text-xs leading-relaxed text-slate-500">
                          {r.description}
                        </p>
                      )}
                      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                        <div className="min-w-0">
                          <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                            Duration
                          </dt>
                          <dd className="mt-1 flex items-center gap-1.5 break-words text-slate-700">
                            <Clock
                              className="h-4 w-4 shrink-0 text-slate-400"
                              aria-hidden
                            />{" "}
                            {r.duration}
                          </dd>
                        </div>
                        <div className="min-w-0">
                          <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                            Closes on
                          </dt>
                          <dd className="mt-1">
                            <ClosesPill value={r.closes} />
                          </dd>
                        </div>
                        <div className="col-span-2 min-w-0">
                          <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                            Roles
                          </dt>
                          <dd className="mt-1 flex items-start gap-1.5 break-words text-slate-700">
                            <BriefcaseBusiness
                              className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                              aria-hidden
                            />{" "}
                            {r.rolesOrQuestions}
                          </dd>
                        </div>
                      </dl>
                      <Link
                        href={`/drive/${r.code}`}
                        className="mt-4 inline-flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-ink px-4 text-sm font-semibold text-white shadow-sm hover:bg-black sm:w-auto"
                      >
                        Register <ArrowRight className="h-4 w-4" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>

                {/* Desktop: table */}
                <div className="hidden w-full lg:block">
                  <Table className="w-full">
                    <THead>
                      <tr className="bg-[#faf7f1]">
                        <TH className="w-[42%] !bg-[#faf7f1] !text-slate-700 !border-b !border-brand-200">
                          Drive
                        </TH>
                        <TH className="!bg-[#faf7f1] !text-slate-700 !border-b !border-brand-200">
                          Duration
                        </TH>
                        <TH className="!bg-[#faf7f1] !text-slate-700 !border-b !border-brand-200">
                          Roles
                        </TH>
                        <TH className="!bg-[#faf7f1] !text-slate-700 !border-b !border-brand-200">
                          Closes on
                        </TH>
                        <TH className="!bg-[#faf7f1] !text-slate-700 !border-b !border-brand-200 text-right">
                          Action
                        </TH>
                      </tr>
                    </THead>

                    <TBody>
                      {rows.map((r) => (
                        <TR key={r.code}>
                          <TD>
                            <p className="font-semibold text-slate-900">
                              {r.name}
                            </p>
                            {r.description && (
                              <p className="mt-0.5 text-sm leading-relaxed text-slate-500">
                                {r.description}
                              </p>
                            )}
                          </TD>

                          <TD className="whitespace-nowrap">
                            <span className="inline-flex items-center gap-2 text-slate-700">
                              <Clock
                                className="h-4 w-4 text-slate-400"
                                aria-hidden
                              />
                              {r.duration}
                            </span>
                          </TD>

                          <TD>
                            <span className="inline-flex items-start gap-2 text-slate-700">
                              <BriefcaseBusiness
                                className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                                aria-hidden
                              />
                              {r.rolesOrQuestions}
                            </span>
                          </TD>

                          <TD className="whitespace-nowrap">
                            <span className="inline-flex items-start gap-2">
                              <CalendarDays
                                className="mt-0.5 h-4 w-4 text-slate-400"
                                aria-hidden
                              />
                              <ClosesPill value={r.closes} />
                            </span>
                          </TD>

                          <TD className="text-right">
                            <Link
                              href={`/drive/${r.code}`}
                              className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg bg-ink px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-black hover:shadow-md"
                            >
                              Register
                              <ArrowRight className="h-4 w-4" aria-hidden />
                            </Link>
                          </TD>
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                </div>
              </>
            )}
            <div className="min-w-0 max-w-full">
              <Pagination
                page={page}
                pageSize={PAGE_SIZE}
                total={total}
                params={{ q: q || undefined }}
              />
            </div>
          </div>
        </section>

        {/* Before you begin */}
        <section aria-labelledby="begin-title" className="mt-12 w-full min-w-0">
          <div className="flex items-center gap-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand-100/80 text-brand-700 ring-1 ring-brand-200">
              <Lightbulb className="h-6 w-6" aria-hidden />
            </span>
            <div className="min-w-0">
              <h2
                id="begin-title"
                className="text-xl font-semibold text-slate-900"
              >
                Before you begin
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Make sure you are ready with the following information.
              </p>
            </div>
          </div>

          {/* Extra top padding: lets the cards lift up on hover without touching the heading. */}
          <div className="mt-5 grid gap-4 pb-2 pt-3 sm:grid-cols-2 lg:grid-cols-4">
            {BEFORE_YOU_BEGIN.map((f) => (
              <div
                key={f.title}
                className="group relative min-w-0 cursor-default overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_6px_20px_rgba(15,23,42,0.05)] transition-all duration-300 ease-out hover:z-10 hover:-translate-y-3 hover:scale-[1.05] hover:border-brand-400 hover:shadow-[0_28px_60px_-12px_rgba(15,23,42,0.28)] active:-translate-y-1 active:scale-[1.02] motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:hover:scale-100"
              >
                {/* Gold bar that slides in across the top on hover */}
                <span
                  className="bg-gold-gradient absolute inset-x-0 top-0 h-1 origin-left scale-x-0 transition-transform duration-500 ease-out group-hover:scale-x-100 motion-reduce:transition-none"
                  aria-hidden
                />
                {/* Soft gold glow that fades in behind the card content */}
                <span
                  className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-brand-300/0 blur-2xl transition-colors duration-500 group-hover:bg-brand-300/40"
                  aria-hidden
                />
                <span className="relative grid h-11 w-11 place-items-center rounded-full bg-brand-100/80 text-brand-700 ring-1 ring-brand-200 transition-all duration-300 group-hover:rotate-[-8deg] group-hover:scale-125 group-hover:bg-ink group-hover:text-brand-300 group-hover:ring-ink motion-reduce:transition-none motion-reduce:group-hover:rotate-0 motion-reduce:group-hover:scale-100">
                  <f.icon className="h-5 w-5" aria-hidden />
                </span>
                <p className="relative mt-4 text-[15px] font-semibold text-slate-900 transition-colors duration-300 group-hover:text-brand-800">
                  {f.title}
                </p>
                <p className="relative mt-1 break-words text-sm leading-relaxed text-slate-500 transition-colors duration-300 group-hover:text-slate-700">
                  {f.text}
                </p>
              </div>
            ))}
          </div>

          <p className="mt-6 inline-flex items-center gap-2 rounded-full bg-brand-100/70 px-4 py-2 text-sm text-slate-700 ring-1 ring-brand-200">
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-brand-700"
              aria-hidden
            />
            <span>
              Read the{" "}
              <Link
                href="/privacy"
                className="font-medium text-slate-900 underline underline-offset-2"
              >
                privacy notice
              </Link>{" "}
              before registering.
            </span>
          </p>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative w-full overflow-hidden border-t border-white/10 bg-[linear-gradient(180deg,#141416_0%,#050506_100%)] text-slate-300">
        <svg
          className="pointer-events-none absolute -right-20 bottom-0 h-40 w-[42rem] text-brand-500/25"
          viewBox="0 0 600 160"
          fill="none"
          aria-hidden
        >
          <path
            d="M0 160 C 180 60, 380 40, 600 0"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <path
            d="M80 160 C 240 90, 420 70, 600 40"
            stroke="currentColor"
            strokeWidth="1"
          />
        </svg>
        <div className="relative mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-4 py-6 text-sm sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:px-10">
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
            <BrandMark compact />
            {(settings.supportEmail || settings.supportPhone) && (
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 sm:border-l sm:border-white/15 sm:pl-6">
                {settings.supportEmail && (
                  <a
                    href={`mailto:${settings.supportEmail}`}
                    className="inline-flex items-center gap-2 hover:text-brand-300"
                  >
                    <Mail className="h-4 w-4 text-brand-400" aria-hidden />
                    <span className="break-all">{settings.supportEmail}</span>
                  </a>
                )}
                {settings.supportPhone && (
                  <a
                    href={`tel:${settings.supportPhone.replace(/\s/g, "")}`}
                    className="inline-flex items-center gap-2 hover:text-brand-300"
                  >
                    <Phone className="h-4 w-4 text-brand-400" aria-hidden />
                    {settings.supportPhone}
                  </a>
                )}
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400">
            <span>
              © {now.getFullYear()} {settings.companyName}
            </span>
            <span className="h-3 w-px bg-white/20" aria-hidden />
            <Link href="/privacy" className="hover:text-brand-300">
              Privacy
            </Link>
            <span className="h-3 w-px bg-white/20" aria-hidden />
            <Link href="/help" className="hover:text-brand-300">
              Help
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

function ClosesPill({ value }: { value: string }) {
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <span
        className={
          value === "No end date"
            ? "text-sm text-slate-500"
            : "whitespace-nowrap text-sm font-medium text-slate-800"
        }
      >
        {value}
      </span>
      <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-200">
        Open now
      </span>
    </span>
  );
}
