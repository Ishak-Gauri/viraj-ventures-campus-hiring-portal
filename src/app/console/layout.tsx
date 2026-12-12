import Link from "next/link";
import { LogOut } from "lucide-react";
import { requireStaff } from "@/lib/auth";
import { can, ROLE_LABELS } from "@/lib/permissions";
import { logoutAction } from "@/app/admin/actions";
import { Sidebar, type NavItem } from "./sidebar";

export const dynamic = "force-dynamic";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  const r = user.role;
  const items: NavItem[] = [
    can(r, "dashboard.view") && { href: "/console", label: "Dashboard", icon: "dashboard" },
    // Staff who manage drives share links from Recruitment drives; HR (no drive access) gets the links page instead.
    can(r, "links.view") && !can(r, "drives.manage") && { href: "/console/links", label: "Test links", icon: "links" },
    can(r, "drives.manage") && { href: "/console/drives", label: "Recruitment drives", icon: "drives" },
    can(r, "drives.manage") && { href: "/console/campus-requests", label: "Campus requests", icon: "campus" },
    can(r, "assessments.manage") && { href: "/console/assessments", label: "Test papers", icon: "assessments" },
    can(r, "banks.manage") && { href: "/console/banks", label: "Role question banks", icon: "banks" },
    can(r, "questions.manage") && { href: "/console/questions/by-drive", label: "Questions by drive", icon: "questions" },
    can(r, "candidates.view") && { href: "/console/candidates", label: "Candidates", icon: "candidates" },
    can(r, "scores.review") && { href: "/console/review", label: "Review queue", icon: "review" },
    can(r, "candidates.view") && { href: "/console/scoreboard", label: "Scoreboard", icon: "scoreboard" },
    can(r, "candidates.view") && { href: "/console/reports", label: "Drive reports", icon: "report" },
    can(r, "users.manage") && { href: "/console/account", label: "Admin account", icon: "users" },
    can(r, "audit.view") && { href: "/console/audit", label: "Audit log", icon: "audit" },
    can(r, "ai.usage.view") && { href: "/console/ai-usage", label: "AI usage & cost", icon: "ai" },
    can(r, "settings.manage") && { href: "/console/settings", label: "Settings", icon: "settings" },
  ].filter(Boolean) as NavItem[];

  const footer = (
    <div className="border-t border-white/10 pt-4">
      <Link href="/console/account" className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-white/5">
        <span className="bg-gold-gradient grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold text-ink">{user.name.charAt(0).toUpperCase()}</span>
        <span className="min-w-0">
          <span className="block break-words text-sm font-medium text-white">{user.name}</span>
          <span className="block break-words text-xs text-brand-300">{ROLE_LABELS[user.role]}</span>
        </span>
      </Link>
      <form action={logoutAction}>
        <button type="submit" className="mt-2 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-400 hover:bg-white/5 hover:text-white">
          <LogOut className="h-4 w-4" aria-hidden /> Sign out
        </button>
      </form>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#f6f4ef] print:bg-white">
      <div className="print:hidden"><Sidebar items={items} footer={footer} /></div>
      <main className="lg:pl-64 print:pl-0">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</div>
      </main>
    </div>
  );
}
