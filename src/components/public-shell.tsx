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

/** Recruitment-team contact (from Admin → Settings). Server component. */
export async function SupportContact({
  tone = "light",
}: {
  tone?: "light" | "dark";
}) {
  const s = await getSettings();
  if (!s.supportEmail && !s.supportPhone) return null;
  const cls =
    tone === "dark"
      ? "text-slate-300 hover:text-brand-300"
      : "text-slate-700 hover:text-brand-700";
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
      <span
        className={
          tone === "dark"
            ? "flex items-center gap-1.5 text-slate-400"
            : "flex items-center gap-1.5 text-slate-500"
        }
      >
        <UserRound className="h-4 w-4" aria-hidden /> {s.supportName}
        {s.supportDesignation ? <span className="opacity-80">· {s.supportDesignation}</span> : null}
      </span>
      {s.supportEmail && (
        <a
          href={`mailto:${s.supportEmail}`}
          className={`flex items-center gap-1.5 ${cls}`}
        >
          <Mail className="h-4 w-4" aria-hidden /> {s.supportEmail}
        </a>
      )}
      {s.supportPhone && (
        <a
          href={`tel:${s.supportPhone.replace(/\s/g, "")}`}
          className={`flex items-center gap-1.5 ${cls}`}
        >
          <Phone className="h-4 w-4" aria-hidden /> {s.supportPhone}
        </a>
      )}
    </div>
  );
}

/**
 * HR / recruitment-team contact card (from Admin → Settings → Organisation & HR contact).
 * Used on the home page, help page, drive pages and the campus drive request page.
 * `showCampusCta` adds the "Placement coordinator? Request a campus drive" link.
 */
export async function HrContactCard({
  tone = "light",
  title = "Contact recruitment team",
  showCampusCta = false,
  className = "",
}: {
  tone?: "light" | "dark";
  title?: string;
  showCampusCta?: boolean;
  className?: string;
}) {
  const s = await getSettings();
  const dark = tone === "dark";
  const box = dark
    ? "rounded-2xl border border-white/15 bg-black/45 p-5 shadow-2xl shadow-black/40 backdrop-blur-md sm:p-6"
    : "rounded-xl border border-slate-200 bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] sm:p-6";
  const label = dark ? "text-white" : "text-slate-900";
  const main = dark ? "text-white" : "text-slate-900";
  const link = dark ? "text-slate-200 hover:text-brand-300" : "text-slate-700 hover:text-brand-700";
  const icon = dark ? "text-brand-400" : "text-brand-700";
  const muted = dark ? "text-slate-300" : "text-slate-500";
  const has = !!(s.supportEmail || s.supportPhone);
  return (
    <div className={`min-w-0 ${box} ${className}`}>
      <p className={`text-sm font-semibold ${label}`}>{title}</p>
      {has ? (
        <ul className="mt-4 space-y-3 text-sm">
          <li className={`flex items-start gap-3 ${main}`}>
            <UserRound className={`mt-0.5 h-4 w-4 shrink-0 ${icon}`} aria-hidden />
            <span className="min-w-0 break-words">
              <span className="block font-semibold">{s.supportName}</span>
              {s.supportDesignation && <span className={`block text-xs ${muted}`}>{s.supportDesignation}</span>}
            </span>
          </li>
          {s.supportEmail && (
            <li>
              <a href={`mailto:${s.supportEmail}`} className={`flex items-center gap-3 ${link}`}>
                <Mail className={`h-4 w-4 shrink-0 ${icon}`} aria-hidden />
                <span className="min-w-0 break-all">{s.supportEmail}</span>
              </a>
            </li>
          )}
          {s.supportPhone && (
            <li>
              <a href={`tel:${s.supportPhone.replace(/\s/g, "")}`} className={`flex items-center gap-3 ${link}`}>
                <Phone className={`h-4 w-4 shrink-0 ${icon}`} aria-hidden />
                <span className="min-w-0 break-words">{s.supportPhone}</span>
              </a>
            </li>
          )}
          {s.supportHours && (
            <li className={`flex items-center gap-3 ${muted}`}>
              <Clock className={`h-4 w-4 shrink-0 ${icon}`} aria-hidden />
              <span className="min-w-0 break-words">{s.supportHours}</span>
            </li>
          )}
        </ul>
      ) : (
        <p className={`mt-4 text-sm ${muted}`}>Contact details will be shared by your placement cell.</p>
      )}
      {showCampusCta && s.campusRequestsEnabled && (
        <Link
          href="/campus-drive-request"
          className={
            dark
              ? "mt-5 flex items-center justify-between gap-3 rounded-xl border border-brand-400/40 bg-brand-400/10 px-4 py-3 text-sm font-semibold text-brand-300 transition hover:bg-brand-400/20"
              : "mt-5 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 hover:bg-white"
          }
        >
          <span className="flex items-center gap-2">
            <Building2 className="h-4 w-4 shrink-0" aria-hidden />
            Placement coordinator? Request a campus drive
          </span>
          <ArrowRight className="h-4 w-4 shrink-0" aria-hidden />
        </Link>
      )}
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
}: {
  children: React.ReactNode;
  right?: React.ReactNode;
  fit?: boolean;
}) {
  const s = await getSettings();
  const year = new Date().getFullYear();
  const navLink = "rounded-md px-3 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300";
  const footLink = "text-sm text-slate-400 transition-colors hover:text-white";
  return (
    <div className="flex min-h-dvh flex-col bg-[#f6f6f4] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-ink">
        <div className={`${PUBLIC_CONTAINER} flex h-16 items-center justify-between gap-4`}>
          <Link href="/" aria-label={`${s.companyName} campus recruitment home`} className="min-w-0 shrink rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300">
            <BrandMark />
          </Link>
          <div className="flex min-w-0 items-center gap-1">
            {!right && (
              <nav aria-label="Main" className="flex items-center gap-1">
                <Link href="/#drives" className={`${navLink} hidden sm:inline-flex`}>
                  Open drives
                </Link>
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

      <footer className="bg-ink text-slate-400">
        <div className={`${PUBLIC_CONTAINER} grid gap-10 py-12 md:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))]`}>
          <div className="min-w-0 space-y-4">
            <BrandMark />
            <p className="max-w-sm text-sm leading-relaxed text-slate-400">
              Online registration and assessment for {s.companyName} campus drives. One attempt per candidate; results are reviewed by our HR team.
            </p>
            <SupportContact tone="dark" />
          </div>
          <nav aria-label="Candidates" className="space-y-3">
            <p className="text-sm font-semibold text-white">Candidates</p>
            <ul className="space-y-2">
              <li><Link href="/#drives" className={footLink}>Open drives</Link></li>
              <li><Link href="/help" className={footLink}>Help &amp; support</Link></li>
              <li><Link href="/privacy" className={footLink}>Privacy notice</Link></li>
            </ul>
          </nav>
          <nav aria-label="Colleges" className="space-y-3">
            <p className="text-sm font-semibold text-white">Colleges</p>
            <ul className="space-y-2">
              {s.campusRequestsEnabled ? (
                <li><Link href="/campus-drive-request" className={footLink}>Request a campus drive</Link></li>
              ) : (
                <li className="text-sm">Contact the recruitment team</li>
              )}
            </ul>
          </nav>
        </div>
        <div className="border-t border-white/[0.08]">
          <div className={`${PUBLIC_CONTAINER} flex flex-wrap items-center justify-between gap-2 py-5 text-xs text-slate-500`}>
            <span>© {year} {s.companyName}. All rights reserved.</span>
            <span>Campus recruitment portal</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
