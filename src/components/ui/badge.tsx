import { cn, titleCase } from "@/lib/utils";

const tones = {
  slate: "bg-slate-100 text-slate-700 ring-slate-200",
  brand: "bg-brand-50 text-brand-800 ring-brand-200",
  green: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-red-50 text-red-800 ring-red-200",
  violet: "bg-violet-50 text-violet-800 ring-violet-200",
} as const;

export type Tone = keyof typeof tones;

export function Badge({ tone = "slate", className, children }: { tone?: Tone; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset", tones[tone], className)}>
      {children}
    </span>
  );
}

const STATUS_TONES: Record<string, Tone> = {
  // generic
  DRAFT: "slate",
  REVIEW: "amber",
  PUBLISHED: "brand",
  ACTIVE: "green",
  OPEN: "green",
  CLOSED: "slate",
  ARCHIVED: "slate",
  APPROVED: "green",
  REJECTED: "red",
  // attempts
  REGISTERED: "slate",
  IN_PROGRESS: "brand",
  SUBMITTED: "violet",
  EVALUATING: "amber",
  EVALUATED: "green",
  // recommendation
  QUALIFIED: "green",
  NOT_QUALIFIED: "red",
  CONDITIONALLY_SELECTED: "amber",
  PENDING_HR_REVIEW: "amber",
  // HR decision
  UNDECIDED: "slate",
  SELECTED: "green",
  ON_HOLD: "amber",
  // eval
  AUTO_SCORED: "slate",
  PENDING_AI: "amber",
  AI_SCORED: "brand",
  NEEDS_REVIEW: "amber",
  REVIEWED: "green",
  AI_FAILED: "red",
  PENDING: "slate",
  // roles
  SYSTEM_ADMIN: "violet",
  ASSESSMENT_ADMIN: "brand",
  HR: "green",
  EVALUATOR: "amber",
  // sources
  AI: "violet",
  MANUAL: "slate",
  IMPORT: "slate",
};

export function StatusBadge({ status, label }: { status: string | null | undefined; label?: string }) {
  if (!status) return <span className="text-slate-400">—</span>;
  return <Badge tone={STATUS_TONES[status] ?? "slate"}>{label ?? titleCase(status)}</Badge>;
}
