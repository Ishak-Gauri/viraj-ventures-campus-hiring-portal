import Link from "next/link";
import { cn } from "@/lib/utils";

/** Switch between the flat question list and the drive → role → questions view. */
export function QuestionTabs({ active }: { active: "list" | "drive" }) {
  const tab = (href: string, label: string, on: boolean) => (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={cn(
        "rounded-md px-4 py-2 text-sm font-medium transition",
        on ? "bg-ink text-brand-300 shadow-sm" : "text-slate-600 hover:bg-white hover:text-slate-900",
      )}
    >
      {label}
    </Link>
  );
  return (
    <div className="mb-4 inline-flex rounded-lg border border-slate-200 bg-slate-100 p-1">
      {tab("/console/questions/by-drive", "By drive → role", active === "drive")}
      {tab("/console/questions", "All questions (list)", active === "list")}
    </div>
  );
}
