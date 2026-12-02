import Link from "next/link";
import {
  ArrowRight,
  Clock,
  FileText,
  Laptop,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
  Wifi,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { BrandMark, SupportContact } from "@/components/public-shell";
import { formatDateTime } from "@/lib/utils";
import type { Prisma } from "@prisma/client";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination, pageOf } from "@/components/pagination";
import { SearchBar } from "@/components/search-bar";

export const dynamic = "force-dynamic";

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
    const snap = (d.assessment?.publishedSnapshot ?? null) as {
      totalQuestions?: number;
    } | null;

    const duration = d.roles.length
      ? "By role"
      : d.assessment
        ? `${d.assessment.durationMinutes} min`
        : "—";

    const rolesOrQuestions = d.roles.length
      ? d.roles.map((r) => r.title).join(", ")
      : snap?.totalQuestions
        ? `${snap.totalQuestions} questions`
        : "—";

    const closes = d.endsAt ? formatDateTime(d.endsAt) : "Open";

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
    <div className="relative flex min-h-dvh w-full max-w-full flex-col overflow-x-hidden bg-[#f7f6f3]">
      {/* Header */}
      <header className="w-full border-b border-brand-500/20 bg-ink">
        <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between gap-2 px-4 sm:px-8 lg:px-10">
          <Link href="/" aria-label="Home" className="min-w-0 shrink">
            <BrandMark />
          </Link>

          <nav className="flex shrink-0 items-center gap-1 text-sm">
            <Link
              href="/help"
              className="rounded-md px-3 py-2 text-slate-300 hover:text-white"
            >
              Help
            </Link>

            <Link
              href="/login"
              className="whitespace-nowrap rounded-md border border-brand-500/60 px-3 py-2 font-medium text-brand-300 hover:bg-brand-500/10 sm:px-4"
            >
              Staff login
            </Link>
          </nav>
        </div>
      </header>

      {/* Intro */}
      <section className="w-full border-b border-brand-500/20 bg-ink">
        <div className="mx-auto grid w-full max-w-[1440px] gap-8 px-4 py-10 sm:px-8 sm:py-14 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-center lg:gap-10">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-400">
              Candidate portal
            </p>

            <h1 className="mt-3 break-words text-2xl font-semibold tracking-tight text-white sm:text-4xl">
              {settings.companyName} Campus Recruitment
            </h1>

            <p className="mt-4 max-w-xl text-sm text-slate-400 sm:text-base">
              Register for your campus drive and complete the online assessment.
              Use the drive link shared by your placement cell. Each candidate
              gets one attempt.
            </p>
          </div>

          <div className="min-w-0 rounded-lg border border-brand-500/25 bg-white/4 p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-400">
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
                      className="flex items-center gap-3 text-slate-300 hover:text-brand-300"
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
                      className="flex items-center gap-3 text-slate-300 hover:text-brand-300"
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
              <p className="mt-4 text-sm text-slate-400">
                Contact details will be shared by your placement cell.
              </p>
            )}
          </div>
        </div>
      </section>

      <main className="mx-auto w-full min-w-0 max-w-[1440px] flex-1 px-4 py-8 sm:px-8 lg:px-10 sm:py-10">
        {/* Open drives */}
        <section
          aria-labelledby="drives-title"
          id="drives"
          className="w-full min-w-0 scroll-mt-6"
        >
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="drives-title"
                className="text-lg font-semibold text-slate-900"
              >
                Open recruitment drives
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Search by drive name, code or college.
              </p>
            </div>

            <span className="shrink-0 rounded-md bg-white px-2.5 py-1 text-sm text-slate-600 ring-1 ring-slate-200">
              {total} open
            </span>
          </div>

          <div className="mt-4 w-full min-w-0 max-w-full overflow-hidden">
            <SearchBar
              placeholder="Search drives, e.g. IIT Roorkee"
              value={q}
            />
          </div>

          <div className="relative mt-4 w-full min-w-0 max-w-full overflow-hidden rounded-lg border border-slate-200 bg-white">
            {rows.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-slate-500 sm:px-6 sm:py-12">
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
                      <p className="break-words font-medium text-slate-900">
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
                          <dd className="mt-0.5 break-words text-slate-700">
                            {r.duration}
                          </dd>
                        </div>

                        <div className="min-w-0">
                          <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                            Closes on
                          </dt>
                          <dd className="mt-0.5 break-words text-slate-700">
                            {r.closes}
                          </dd>
                        </div>

                        <div className="col-span-2 min-w-0">
                          <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">
                            Roles / questions
                          </dt>
                          <dd className="mt-0.5 break-words text-slate-700">
                            {r.rolesOrQuestions}
                          </dd>
                        </div>
                      </dl>

                      <Link
                        href={`/drive/${r.code}`}
                        className="mt-4 inline-flex h-10 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-md bg-ink px-4 text-sm font-medium text-brand-300 hover:bg-ink-soft sm:w-auto"
                      >
                        Register
                        <ArrowRight className="h-4 w-4" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>

                {/* Desktop: table */}
                <div className="hidden w-full overflow-x-auto lg:block">
                  <Table className="w-full">
                    <THead>
                      <tr>
                        <TH className="w-[42%]">Drive</TH>
                        <TH>Duration</TH>
                        <TH>Roles / questions</TH>
                        <TH>Closes on</TH>
                        <TH className="text-right">Action</TH>
                      </tr>
                    </THead>

                    <TBody>
                      {rows.map((r) => (
                        <TR key={r.code}>
                          <TD>
                            <p className="font-medium text-slate-900">
                              {r.name}
                            </p>

                            {r.description && (
                              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                                {r.description}
                              </p>
                            )}
                          </TD>

                          <TD className="whitespace-nowrap">{r.duration}</TD>
                          <TD>{r.rolesOrQuestions}</TD>
                          <TD className="whitespace-nowrap">{r.closes}</TD>

                          <TD className="text-right">
                            <Link
                              href={`/drive/${r.code}`}
                              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md bg-ink px-4 text-sm font-medium text-brand-300 hover:bg-ink-soft"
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

            <div className="min-w-0 max-w-full overflow-x-auto">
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
        <section
          aria-labelledby="begin-title"
          className="mt-10 w-full min-w-0 border-t border-slate-200 pt-8 sm:mt-12 sm:pt-10"
        >
          <h2 id="begin-title" className="text-lg font-semibold text-slate-900">
            Before you begin
          </h2>

          <div className="mt-4 grid gap-px overflow-visible rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">
            {[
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
                icon: ShieldCheck,
                title: "Evaluation",
                text: "Answer keys and rubrics; final decisions are made by HR.",
              },
            ].map((f) => (
              <div
                key={f.title}
                className="group relative z-0 min-w-0 rounded-lg bg-white p-4 shadow-none transition-[transform,box-shadow] duration-300 ease-out hover:z-20 hover:-translate-y-2 hover:scale-[1.025] hover:shadow-[0_14px_35px_rgba(0,0,0,0.13)] focus-within:z-20 sm:p-5 motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:hover:scale-100"
              >
                <f.icon className="h-5 w-5 text-brand-600" aria-hidden />

                <p className="mt-3 text-sm font-semibold text-slate-900">
                  {f.title}
                </p>

                <p className="mt-1 break-words text-sm text-slate-500">
                  {f.text}
                </p>
              </div>
            ))}
          </div>

          <p className="mt-4 flex items-start gap-2 text-sm text-slate-500">
            <FileText className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />

            <span>
              Read the{" "}
              <Link
                href="/privacy"
                className="font-medium text-slate-700 underline"
              >
                privacy notice
              </Link>{" "}
              before registering.
            </span>
          </p>
        </section>
      </main>

      {/* Footer */}
      <footer className="w-full border-t border-brand-500/20 bg-ink text-slate-400">
        <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-4 py-6 text-sm sm:px-8 lg:px-10 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <SupportContact tone="dark" />
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
            <span>
              © {now.getFullYear()} {settings.companyName}
            </span>

            <Link href="/privacy" className="hover:text-brand-300">
              Privacy
            </Link>

            <Link href="/help" className="hover:text-brand-300">
              Help
            </Link>

            <Link href="/login" className="hover:text-brand-300">
              Staff login
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
