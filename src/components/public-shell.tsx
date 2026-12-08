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
    : "rounded-2xl border border-brand-200 bg-brand-50/50 p-5 sm:p-6";
  const label = dark ? "text-brand-400" : "text-brand-800";
  const main = dark ? "text-white" : "text-slate-900";
  const link = dark ? "text-slate-200 hover:text-brand-300" : "text-slate-700 hover:text-brand-700";
  const icon = dark ? "text-brand-400" : "text-brand-700";
  const muted = dark ? "text-slate-300" : "text-slate-500";
  const has = !!(s.supportEmail || s.supportPhone);
  return (
    <div className={`min-w-0 ${box} ${className}`}>
      <p className={`text-xs font-semibold uppercase tracking-[0.18em] ${label}`}>{title}</p>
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
              : "mt-5 flex items-center justify-between gap-3 rounded-xl border border-brand-300 bg-white px-4 py-3 text-sm font-semibold text-brand-800 transition hover:bg-brand-50"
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
  return (
    <div className="flex min-h-dvh flex-col bg-[#f7f6f3]">
      <header className="sticky top-0 z-30 border-b border-brand-500/20 bg-ink/95 text-white backdrop-blur">
        <div
          className={`${PUBLIC_CONTAINER} flex h-16 items-center justify-between`}
        >
          <Link href="/" aria-label="Home">
            <BrandMark />
          </Link>
          <div className="text-white [&_.text-slate-500]:text-slate-400 [&_.text-slate-900]:text-white">
            {right}
          </div>
        </div>
      </header>
      <main
        className={fit ? "flex flex-1 items-center justify-center" : "flex-1"}
      >
        {children}
      </main>
      <footer className="border-t border-brand-500/20 bg-ink text-slate-400">
        <div
          className={`${PUBLIC_CONTAINER} flex flex-col gap-4 py-6 text-xs md:flex-row md:items-center md:justify-between`}
        >
          <SupportContact tone="dark" />
          <div className="flex flex-wrap items-center gap-4">
            <span>
              © {new Date().getFullYear()} {s.companyName}
            </span>
            <Link href="/privacy" className="hover:text-brand-300">
              Privacy notice
            </Link>
            <Link href="/help" className="hover:text-brand-300">
              Help &amp; support
            </Link>
            {s.campusRequestsEnabled && (
              <Link href="/campus-drive-request" className="font-medium text-brand-300 hover:text-brand-200">
                Request a campus drive
              </Link>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
