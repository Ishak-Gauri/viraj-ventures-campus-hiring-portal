import Link from "next/link";
import { ArrowRight, Building2, Clock, Mail, Phone, UserRound } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { BrandMark } from "./brand-mark";

export { BrandMark };

/**
 * ONE width for every candidate-side page (header, content, footer).
 * Same as the home page: max 1440px, padding 16px (mobile) / 32px (sm) / 40px (lg).
 * Change it here and the whole candidate side follows.
 */
export const PUBLIC_CONTAINER =
  "mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-10";

/** Phone number as a `tel:` link target. */
const telOf = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

/**
 * HR / recruitment-team contact (from Admin → Settings → Organisation & HR contact), drawn as a small
 * bordered table: one row per detail, label on the left. Used on the help, drive and campus request pages.
 * `showCampusCta` adds the "Placement coordinator? Request a campus drive" row at the bottom.
 */
export async function HrContactCard({
  title = "Contact recruitment team",
  showCampusCta = false,
  className = "",
  tone = "dark",
}: {
  title?: string;
  showCampusCta?: boolean;
  className?: string;
  tone?: "light" | "dark";
}) {
  const s = await getSettings();
  const dark = tone === "dark";
  const has = !!(s.supportEmail || s.supportPhone);
  const row = "grid grid-cols-[4.5rem_minmax(0,1fr)] items-start gap-3 px-5 py-3.5 text-sm";
  const label = dark ? "text-slate-500" : "text-slate-500";
  const strong = dark ? "text-white" : "text-slate-900";
  const link = dark
    ? "font-medium text-white underline decoration-white/25 underline-offset-4 transition-colors hover:text-brand-200 hover:decoration-brand-300"
    : "font-medium text-slate-900 underline decoration-slate-300 underline-offset-4 transition-colors hover:decoration-slate-900";
  return (
    <div
      className={`min-w-0 overflow-hidden rounded-2xl border ${
        dark ? "border-white/[0.08] bg-ink-soft" : "border-slate-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04),0_12px_32px_-24px_rgba(16,24,40,0.18)]"
      } ${className}`}
    >
      <p className={`border-b px-5 py-4 text-base font-semibold tracking-tight ${dark ? "border-white/[0.08] text-white" : "border-slate-200 text-slate-900"}`}>{title}</p>
      {has ? (
        <dl className={`divide-y ${dark ? "divide-white/[0.06]" : "divide-slate-100"}`}>
          <div className={row}>
            <dt className={label}>Contact</dt>
            <dd className="min-w-0 break-words">
              <span className={`block font-medium ${strong}`}>{s.supportName}</span>
              {s.supportDesignation && <span className="block text-xs text-slate-500">{s.supportDesignation}</span>}
            </dd>
          </div>
          {s.supportEmail && (
            <div className={row}>
              <dt className={label}>E-mail</dt>
              <dd className="min-w-0 break-words">
                <a href={`mailto:${s.supportEmail}`} className={link}>{s.supportEmail}</a>
              </dd>
            </div>
          )}
          {s.supportPhone && (
            <div className={row}>
              <dt className={label}>Phone</dt>
              <dd className="min-w-0">
                <a href={telOf(s.supportPhone)} className={`${link} tabular-nums`}>{s.supportPhone}</a>
              </dd>
            </div>
          )}
          {s.supportHours && (
            <div className={row}>
              <dt className={label}>Hours</dt>
              <dd className={`min-w-0 ${dark ? "text-slate-300" : "text-slate-700"}`}>{s.supportHours}</dd>
            </div>
          )}
        </dl>
      ) : (
        <p className={`px-5 py-4 text-sm ${dark ? "text-slate-400" : "text-slate-600"}`}>Contact details will be shared by your placement cell.</p>
      )}
      {showCampusCta && s.campusRequestsEnabled && (
        <Link
          href="/campus-drive-request"
          className={`group flex items-center justify-between gap-3 border-t px-5 py-3.5 text-sm font-medium transition-colors ${
            dark ? "border-white/[0.08] bg-brand-300/[0.06] text-brand-200 hover:bg-brand-300/[0.12]" : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-brand-50"
          }`}
        >
          <span className="flex items-center gap-2">
            <Building2 className={`h-4 w-4 shrink-0 ${dark ? "text-brand-300" : "text-slate-500"}`} aria-hidden />
            Placement coordinator? Request a campus drive
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden />
        </Link>
      )}
    </div>
  );
}

/** Title band for the simple public pages (help, privacy): breadcrumb, title, one line of description. */
export function PageHeader({ title, description, children }: { title: string; description?: string; children?: React.ReactNode }) {
  return (
    <div className="border-b border-white/[0.08] bg-ink">
      <div className={`${PUBLIC_CONTAINER} py-10 sm:py-12`}>
        <nav aria-label="Breadcrumb" className="text-sm text-slate-400">
          <ol className="flex items-center gap-2">
            <li>
              <Link href="/" className="transition-colors hover:text-white">Home</Link>
            </li>
            <li aria-hidden className="text-slate-600">/</li>
            <li aria-current="page" className="text-slate-200">{title}</li>
          </ol>
        </nav>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0 max-w-2xl">
            <h1 className="text-3xl font-semibold tracking-[-0.025em] text-white sm:text-[2.75rem] sm:leading-[1.1]">{title}</h1>
            {description && <p className="mt-4 text-base leading-relaxed text-slate-400 sm:text-lg">{description}</p>}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * `fit`: for short, single-card pages (e.g. "Assessment submitted"). The content is centred between the
 * header and the footer so the whole page fits one screen without scrolling. If the screen is really too
 * small for the content (phone in landscape), it still scrolls instead of cutting the content off.
 */
export async function PublicShell({
  children,
  right,
  fit = false,
  dark = false,
}: {
  children: React.ReactNode;
  right?: React.ReactNode;
  fit?: boolean;
  /** Black & gold page background (home, drive, help, privacy) */
  dark?: boolean;
}) {
  const s = await getSettings();
  const year = new Date().getFullYear();
  const navLink = "rounded-md px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300";
  const footLink = "text-sm text-slate-400 transition-colors hover:text-white";
  const footHead = "text-sm font-semibold text-white";
  return (
    <div className={dark ? "ui-dark flex min-h-dvh flex-col bg-ink text-slate-300" : "flex min-h-dvh flex-col bg-[#f6f6f4] text-slate-900"}>
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-ink">
        <div className={`${PUBLIC_CONTAINER} flex h-16 items-center justify-between gap-4`}>
          <Link href="/" aria-label={`${s.companyName} campus recruitment home`} className="min-w-0 shrink rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300">
            <BrandMark />
          </Link>
          <div className="flex min-w-0 items-center gap-1">
            {!right && (
              <nav aria-label="Main" className="flex items-center gap-1">
                {s.campusRequestsEnabled && (
                  <Link href="/campus-drive-request" className={`${navLink} hidden md:inline-flex`}>
                    For colleges
                  </Link>
                )}
                <Link href="/help" className={navLink}>
                  Help
                </Link>
              </nav>
            )}
            {right && <div className="text-white [&_.text-slate-500]:text-slate-400 [&_.text-slate-900]:text-white">{right}</div>}
          </div>
        </div>
      </header>

      <main className={fit ? "flex flex-1 items-center justify-center" : "flex-1"}>{children}</main>

      <footer className="relative bg-[#070708] text-slate-400">
        <span className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-brand-300/40 to-transparent" aria-hidden />
        <div className={`${PUBLIC_CONTAINER} grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,0.8fr)_minmax(0,0.8fr)_minmax(0,1.3fr)] lg:gap-12`}>
          <div className="min-w-0 sm:col-span-2 lg:col-span-1">
            <BrandMark />
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-slate-400">
              Online registration and assessment for {s.companyName} campus drives. One attempt per candidate; results are reviewed by our HR team.
            </p>
          </div>
          <nav aria-label="Candidates">
            <p className={footHead}>Candidates</p>
            <ul className="mt-4 space-y-3">
              <li><Link href="/#drives" className={footLink}>Open drives</Link></li>
              <li><Link href="/help" className={footLink}>Help &amp; support</Link></li>
              <li><Link href="/privacy" className={footLink}>Privacy notice</Link></li>
            </ul>
          </nav>
          <nav aria-label="Colleges">
            <p className={footHead}>Colleges</p>
            <ul className="mt-4 space-y-3">
              {s.campusRequestsEnabled ? (
                <li><Link href="/campus-drive-request" className={footLink}>Request a campus drive</Link></li>
              ) : (
                <li className="text-sm">Contact the recruitment team</li>
              )}
            </ul>
          </nav>
          <div className="min-w-0 sm:col-span-2 lg:col-span-1">
            <p className={footHead}>Recruitment team</p>
            {s.supportEmail || s.supportPhone ? (
              <ul className="mt-4 divide-y divide-white/[0.08] overflow-hidden rounded-lg border border-white/[0.1] text-sm">
                <li className="flex items-start gap-3 px-4 py-3">
                  <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" aria-hidden />
                  <span className="min-w-0 break-words text-slate-200">
                    {s.supportName}
                    {s.supportDesignation && <span className="block text-xs text-slate-500">{s.supportDesignation}</span>}
                  </span>
                </li>
                {s.supportEmail && (
                  <li>
                    <a href={`mailto:${s.supportEmail}`} className="flex items-center gap-3 px-4 py-3 text-slate-300 transition-colors hover:bg-white/[0.04] hover:text-white">
                      <Mail className="h-4 w-4 shrink-0 text-brand-300" aria-hidden />
                      <span className="min-w-0 break-all">{s.supportEmail}</span>
                    </a>
                  </li>
                )}
                {s.supportPhone && (
                  <li>
                    <a href={telOf(s.supportPhone)} className="flex items-center gap-3 px-4 py-3 tabular-nums text-slate-300 transition-colors hover:bg-white/[0.04] hover:text-white">
                      <Phone className="h-4 w-4 shrink-0 text-brand-300" aria-hidden />
                      {s.supportPhone}
                    </a>
                  </li>
                )}
                {s.supportHours && (
                  <li className="flex items-center gap-3 px-4 py-3 text-slate-400">
                    <Clock className="h-4 w-4 shrink-0 text-brand-300" aria-hidden />
                    {s.supportHours}
                  </li>
                )}
              </ul>
            ) : (
              <p className="mt-4 text-sm">Contact details will be shared by your placement cell.</p>
            )}
          </div>
        </div>
        <div className="border-t border-white/[0.08]">
          <div className={`${PUBLIC_CONTAINER} flex flex-col gap-3 py-6 text-sm text-slate-500 sm:flex-row sm:items-center sm:justify-between`}>
            <span>© {year} {s.companyName}. All rights reserved.</span>
            <nav aria-label="Legal" className="flex items-center gap-5">
              <Link href="/privacy" className="transition-colors hover:text-white">Privacy</Link>
              <Link href="/help" className="transition-colors hover:text-white">Help</Link>
            </nav>
          </div>
        </div>
      </footer>
    </div>
  );
}
