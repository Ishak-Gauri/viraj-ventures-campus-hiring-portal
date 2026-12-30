import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Clock,
  Mail,
  Phone,
  UserRound,
} from "lucide-react";
import { getSettings } from "@/lib/settings";
import { BrandMark } from "./brand-mark";

export { BrandMark };

export const PUBLIC_CONTAINER =
  "mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-10";

const telOf = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

export async function HrContactCard({
  title = "Contact recruitment team",
  showCampusCta = false,
  className = "",
  tone = "warm",
}: {
  title?: string;
  showCampusCta?: boolean;
  className?: string;
  tone?: "light" | "warm";
}) {
  const s = await getSettings();
  const warm = tone === "warm";
  const has = !!(s.supportEmail || s.supportPhone);
  const row =
    "grid grid-cols-[4.5rem_minmax(0,1fr)] items-start gap-3 px-5 py-3.5 text-sm";
  const label = warm ? "text-stone-500" : "text-slate-500";
  const strong = warm ? "text-ink" : "text-slate-900";
  const link = warm
    ? "font-medium text-ink underline decoration-stone-300 underline-offset-4 transition-colors hover:text-brand-800 hover:decoration-brand-700"
    : "font-medium text-slate-900 underline decoration-slate-300 underline-offset-4 transition-colors hover:decoration-slate-900";

  return (
    <div
      className={`min-w-0 overflow-hidden rounded-2xl border ${
        warm
          ? "border-[#e6d9bf] bg-[#fffcf6] shadow-[0_1px_2px_rgba(95,77,49,0.06),0_16px_40px_-28px_rgba(95,77,49,0.35)]"
          : "border-slate-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_32px_-24px_rgba(16,24,40,0.18)]"
      } ${className}`}
    >
      <p
        className={`border-b px-5 py-4 text-base font-semibold tracking-tight ${warm ? "border-[#e6d9bf] text-ink" : "border-slate-200 text-slate-900"}`}
      >
        {title}
      </p>

      {has ? (
        <dl
          className={`divide-y ${warm ? "divide-[#efe5d1]" : "divide-slate-100"}`}
        >
          <div className={row}>
            <dt className={label}>Contact</dt>
            <dd className="min-w-0 break-words">
              <span className={`block font-medium ${strong}`}>
                {s.supportName}
              </span>
              {s.supportDesignation && (
                <span className="block text-xs text-stone-500">
                  {s.supportDesignation}
                </span>
              )}
            </dd>
          </div>

          {s.supportEmail && (
            <div className={row}>
              <dt className={label}>E-mail</dt>
              <dd className="min-w-0 break-words">
                <a href={`mailto:${s.supportEmail}`} className={link}>
                  {s.supportEmail}
                </a>
              </dd>
            </div>
          )}

          {s.supportPhone && (
            <div className={row}>
              <dt className={label}>Phone</dt>
              <dd className="min-w-0">
                <a
                  href={telOf(s.supportPhone)}
                  className={`${link} tabular-nums`}
                >
                  {s.supportPhone}
                </a>
              </dd>
            </div>
          )}

          {s.supportHours && (
            <div className={row}>
              <dt className={label}>Hours</dt>
              <dd
                className={`min-w-0 ${warm ? "text-stone-700" : "text-slate-700"}`}
              >
                {s.supportHours}
              </dd>
            </div>
          )}
        </dl>
      ) : (
        <p
          className={`px-5 py-4 text-sm ${warm ? "text-stone-600" : "text-slate-600"}`}
        >
          Contact details will be shared by your placement cell.
        </p>
      )}

      {showCampusCta && s.campusRequestsEnabled && (
        <Link
          href="/campus-drive-request"
          className={`group flex items-center justify-between gap-3 border-t px-5 py-3.5 text-sm font-medium transition-colors ${
            warm
              ? "border-[#e6d9bf] bg-brand-50 text-brand-800 hover:bg-brand-100"
              : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-brand-50"
          }`}
        >
          <span className="flex items-center gap-2">
            <Building2
              className={`h-4 w-4 shrink-0 ${warm ? "text-brand-700" : "text-slate-500"}`}
              aria-hidden
            />
            Placement coordinator? Request a campus drive
          </span>
          <ArrowRight
            className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
            aria-hidden
          />
        </Link>
      )}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="border-b border-brand-300/30 bg-ink bg-[radial-gradient(55%_90%_at_90%_0%,rgba(227,205,166,0.10),transparent_70%)]">
      <div className={`${PUBLIC_CONTAINER} py-10 sm:py-12`}>
        <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
          <ol className="flex items-center gap-2">
            <li>
              <Link href="/" className="transition-colors hover:text-white">
                Home
              </Link>
            </li>
            <li aria-hidden className="text-slate-600">
              /
            </li>
            <li aria-current="page" className="text-slate-200">
              {title}
            </li>
          </ol>
        </nav>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 max-w-2xl">
            <h1 className="text-3xl font-semibold tracking-[-0.025em] text-white sm:text-[2.75rem] sm:leading-[1.1]">
              {title}
            </h1>
            {description && (
              <p className="mt-4 text-base leading-relaxed text-slate-400 sm:text-lg">
                {description}
              </p>
            )}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

export async function PublicShell({
  children,
  right,
  fit = false,
  dark = false,
}: {
  children: React.ReactNode;
  right?: React.ReactNode;
  fit?: boolean;
  dark?: boolean;
}) {
  const s = await getSettings();
  const year = new Date().getFullYear();

  const navLink =
    "rounded-md px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300";

  const footLink = "text-sm text-slate-400 transition-colors hover:text-white";

  const footHead = "text-sm font-semibold text-white";

  return (
    <div
      className={
        dark
          ? "ui-warm flex min-h-dvh flex-col bg-[#f4eee2] text-stone-700"
          : "flex min-h-dvh flex-col bg-[#f6f6f4] text-slate-900"
      }
    >
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-ink">
        <div
          className={`${PUBLIC_CONTAINER} flex h-16 items-center justify-between gap-4`}
        >
          <Link
            href="/"
            aria-label={`${s.companyName} campus recruitment home`}
            className="min-w-0 shrink rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
          >
            <BrandMark />
          </Link>

          <div className="flex min-w-0 items-center gap-1">
            {!right && (
              <nav aria-label="Main" className="flex items-center gap-1">
                {s.campusRequestsEnabled && (
                  <Link
                    href="/campus-drive-request"
                    className={`${navLink} hidden md:inline-flex`}
                  >
                    For colleges
                  </Link>
                )}

                <Link href="/help" className={navLink}>
                  Help
                </Link>
              </nav>
            )}

            {right && (
              <div className="text-white [&_.text-slate-500]:text-slate-400 [&_.text-slate-900]:text-white">
                {right}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main */}
      <main
        className={fit ? "flex flex-1 items-center justify-center" : "flex-1"}
      >
        {children}
      </main>

      {/* Footer */}
      <footer className="relative bg-[#070708] text-slate-400">
        <span
          className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-300/40 to-transparent"
          aria-hidden
        />

        <div
          className={`
            ${PUBLIC_CONTAINER}
            grid grid-cols-2
            gap-x-4 gap-y-9
            py-10 sm:py-14
            min-[600px]:grid-cols-4
            min-[600px]:gap-x-5
            min-[600px]:gap-y-10
            xl:grid-cols-[minmax(0,1.5fr)_minmax(130px,0.8fr)_minmax(130px,0.8fr)_minmax(280px,1.3fr)]
            xl:gap-x-8
          `}
        >
          {/* Brand */}
          <div
            className="
              col-span-2
              min-[600px]:col-span-4
              min-w-0 w-full overflow-hidden
              border-b border-white/[0.08]
              pb-8
              xl:col-span-1
              xl:border-0
              xl:pb-0
            "
          >
            <Link
              href="/"
              aria-label={`${s.companyName} campus recruitment home`}
              className="inline-block w-fit max-w-full min-w-0 overflow-hidden rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            >
              <BrandMark />
            </Link>

            <p className="mt-4 w-full max-w-sm break-words text-sm leading-relaxed text-slate-400 sm:mt-5">
              Online registration and assessment for {s.companyName} campus
              drives. One attempt per candidate; results are reviewed by our HR
              team.
            </p>
          </div>

          {/* Candidates */}
          <nav
            aria-label="Candidates"
            className="col-span-1 min-w-0 xl:col-span-1"
          >
            <p className={footHead}>Candidates</p>

            <ul className="mt-3 space-y-2.5 sm:mt-4 sm:space-y-3">
              <li>
                <Link href="/#drives" className={`${footLink} break-words`}>
                  Open drives
                </Link>
              </li>
              <li>
                <Link href="/help" className={`${footLink} break-words`}>
                  Help &amp; support
                </Link>
              </li>
              <li>
                <Link href="/privacy" className={`${footLink} break-words`}>
                  Privacy notice
                </Link>
              </li>
            </ul>
          </nav>

          {/* Colleges */}
          <nav
            aria-label="Colleges"
            className="col-span-1 min-w-0 xl:col-span-1"
          >
            <p className={footHead}>Colleges</p>

            <ul className="mt-3 space-y-2.5 sm:mt-4 sm:space-y-3">
              {s.campusRequestsEnabled ? (
                <li>
                  <Link
                    href="/campus-drive-request"
                    className={`${footLink} break-words`}
                  >
                    Request a campus drive
                  </Link>
                </li>
              ) : (
                <li className="break-words text-sm">
                  Contact the recruitment team
                </li>
              )}
            </ul>
          </nav>

          {/* Recruitment team */}
          <div
            className="
              col-span-2 min-w-0 w-full
              xl:col-span-1
            "
          >
            <p className={footHead}>Recruitment team</p>

            {s.supportEmail || s.supportPhone ? (
              <ul
                className="
                  mt-4 box-border
                  w-full max-w-full
                  min-[600px]:w-[260px]
                  min-[600px]:max-w-none
                  xl:w-full xl:max-w-full
                  grid grid-cols-1
                  divide-y divide-white/[0.08]
                  overflow-hidden rounded-lg
                  border border-white/[0.1]
                  text-sm
                "
              >
                <li className="flex min-w-0 items-start gap-3 px-4 py-3">
                  <UserRound
                    className="mt-0.5 h-4 w-4 shrink-0 text-brand-300"
                    aria-hidden
                  />

                  <span className="min-w-0 flex-1 break-words text-slate-200">
                    {s.supportName}

                    {s.supportDesignation && (
                      <span className="block break-words text-xs text-slate-500">
                        {s.supportDesignation}
                      </span>
                    )}
                  </span>
                </li>

                {s.supportEmail && (
                  <li className="min-w-0">
                    <a
                      href={`mailto:${s.supportEmail}`}
                      className="flex min-h-[48px] w-full min-w-0 items-center gap-3 px-4 py-3 text-slate-300 transition-colors hover:bg-white/[0.04] hover:text-white"
                    >
                      <Mail
                        className="h-4 w-4 shrink-0 text-brand-300"
                        aria-hidden
                      />

                      <span className="min-w-0 flex-1 break-all">
                        {s.supportEmail}
                      </span>
                    </a>
                  </li>
                )}

                {s.supportPhone && (
                  <li className="min-w-0">
                    <a
                      href={telOf(s.supportPhone)}
                      className="flex min-h-[48px] w-full min-w-0 items-center gap-3 px-4 py-3 tabular-nums text-slate-300 transition-colors hover:bg-white/[0.04] hover:text-white"
                    >
                      <Phone
                        className="h-4 w-4 shrink-0 text-brand-300"
                        aria-hidden
                      />

                      <span className="min-w-0 flex-1 break-words">
                        {s.supportPhone}
                      </span>
                    </a>
                  </li>
                )}

                {s.supportHours && (
                  <li className="flex min-w-0 items-start gap-3 px-4 py-3">
                    <Clock
                      className="mt-0.5 h-4 w-4 shrink-0 text-brand-300"
                      aria-hidden
                    />

                    <span className="min-w-0 flex-1 break-words text-slate-400">
                      {s.supportHours}
                    </span>
                  </li>
                )}
              </ul>
            ) : (
              <div className="mt-4 box-border w-full max-w-full rounded-lg border border-white/[0.1] px-4 py-3 min-[600px]:w-[260px] min-[600px]:max-w-none xl:w-full xl:max-w-full">
                <p className="text-sm">
                  Contact details will be shared by your placement cell.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Copyright */}
        <div className="border-t border-white/[0.08]">
          <div
            className={`${PUBLIC_CONTAINER} flex flex-col items-start justify-between gap-4 py-5 text-xs text-slate-500 sm:flex-row sm:items-center sm:py-6 sm:text-sm`}
          >
            <span>
              © {year} {s.companyName}. All rights reserved.
            </span>

            <nav aria-label="Legal" className="flex items-center gap-5">
              <Link
                href="/privacy"
                className="transition-colors hover:text-white"
              >
                Privacy
              </Link>

              <Link href="/help" className="transition-colors hover:text-white">
                Help
              </Link>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}
