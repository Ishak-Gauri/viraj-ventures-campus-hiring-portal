"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BookOpen,
  ClipboardCheck,
  ClipboardList,
  FileSearch,
  Gauge,
  LayoutDashboard,
  Menu,
  ScrollText,
  Sparkles,
  Users,
  UserCog,
  Building2,
  Library,
  Link2,
  Settings,
  Trophy,
  School,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/brand-mark";

export interface NavItem {
  href: string;
  label: string;
  icon: keyof typeof ICONS;
}

const ICONS = {
  dashboard: LayoutDashboard,
  drives: Building2,
  assessments: ClipboardList,
  questions: BookOpen,
  generate: Sparkles,
  candidates: Users,
  review: ClipboardCheck,
  users: UserCog,
  audit: ScrollText,
  report: FileSearch,
  links: Link2,
  banks: Library,
  settings: Settings,
  ai: Gauge,
  scoreboard: Trophy,
  campus: School,
};

function NavList({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="space-y-1" aria-label="Console">
      {items.map((it) => {
        const Icon = ICONS[it.icon];
        const base = it.href.replace(/\/by-drive$/, "");
        const active = it.href === "/console" ? pathname === "/console" : pathname.startsWith(base);
        return (
          <Link
            key={it.href}
            href={it.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition",
              active ? "bg-brand-500/15 text-brand-300 ring-1 ring-inset ring-brand-500/30" : "text-slate-400 hover:bg-white/5 hover:text-white",
            )}
          >
            <Icon className={cn("h-[18px] w-[18px]", active ? "text-brand-400" : "text-slate-500")} aria-hidden />
            {it.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function Sidebar({ items, footer, mobileActions }: { items: NavItem[]; footer: React.ReactNode; mobileActions?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-brand-500/20 bg-ink px-4 text-white lg:hidden">
        <BrandMark />
        <div className="flex items-center gap-1">
          {mobileActions}
          <button onClick={() => setOpen(true)} className="rounded-md p-2 text-brand-300 hover:bg-white/10" aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/50" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 flex-col bg-ink p-4 text-white shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              <BrandMark />
              <button onClick={() => setOpen(false)} className="rounded-md p-1 text-slate-300 hover:bg-white/10" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
              <NavList items={items} onNavigate={() => setOpen(false)} />
            </div>
            <div className="shrink-0 pt-3">{footer}</div>
          </div>
        </div>
      )}
      {/* Desktop */}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 flex-col border-r border-brand-500/20 bg-ink px-4 py-5 text-white lg:flex">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-brand-500/10 to-transparent" aria-hidden />
        <div className="relative mb-8 px-2">
          <BrandMark compact />
          <p className="mt-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-brand-400">Recruitment Console</p>
        </div>
        {/* The menu scrolls on short screens so the account box and Sign out always stay visible. */}
        <div className="relative -mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          <NavList items={items} />
        </div>
        <div className="relative shrink-0 pt-3">{footer}</div>
      </aside>
    </>
  );
}
