import Link from "next/link";
import { Mail, Phone, UserRound } from "lucide-react";
import { getSettings } from "@/lib/settings";
import { BrandMark } from "./brand-mark";

export { BrandMark };

/** Recruitment-team contact (from Admin → Settings). Server component. */
export async function SupportContact({ tone = "light" }: { tone?: "light" | "dark" }) {
  const s = await getSettings();
  if (!s.supportEmail && !s.supportPhone) return null;
  const cls = tone === "dark" ? "text-slate-300 hover:text-brand-300" : "text-slate-700 hover:text-brand-700";
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm">
      <span className={tone === "dark" ? "flex items-center gap-1.5 text-slate-400" : "flex items-center gap-1.5 text-slate-500"}>
        <UserRound className="h-4 w-4" aria-hidden /> {s.supportName}
      </span>
      {s.supportEmail && (
        <a href={`mailto:${s.supportEmail}`} className={`flex items-center gap-1.5 ${cls}`}>
          <Mail className="h-4 w-4" aria-hidden /> {s.supportEmail}
        </a>
      )}
      {s.supportPhone && (
        <a href={`tel:${s.supportPhone.replace(/\s/g, "")}`} className={`flex items-center gap-1.5 ${cls}`}>
          <Phone className="h-4 w-4" aria-hidden /> {s.supportPhone}
        </a>
      )}
    </div>
  );
}

export async function PublicShell({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  const s = await getSettings();
  return (
    <div className="flex min-h-dvh flex-col bg-[#f7f6f3]">
      <header className="sticky top-0 z-30 border-b border-brand-500/20 bg-ink/95 text-white backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="Home">
            <BrandMark />
          </Link>
          <div className="text-white [&_.text-slate-500]:text-slate-400 [&_.text-slate-900]:text-white">{right}</div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-brand-500/20 bg-ink text-slate-400">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 text-xs sm:px-6 md:flex-row md:items-center md:justify-between">
          <SupportContact tone="dark" />
          <div className="flex flex-wrap items-center gap-4">
            <span>© {new Date().getFullYear()} {s.companyName}</span>
            <Link href="/privacy" className="hover:text-brand-300">Privacy notice</Link>
            <Link href="/help" className="hover:text-brand-300">Help &amp; support</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}