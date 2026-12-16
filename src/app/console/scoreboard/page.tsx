import Link from "next/link";
import { Building2, BriefcaseBusiness, Crown, Download, ListOrdered, Medal, Trophy, Users, X } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Pagination, pageOf } from "@/components/pagination";
import { DrivePicker } from "@/components/drive-picker";
import { cn, formatDuration, pct } from "@/lib/utils";
import { denseRank, groupStats, sectionMarks, sectionTitles, type GroupStat } from "@/lib/leaderboard";
import type { SectionScore } from "@/lib/types";
import { AutoSubmit } from "@/components/auto-submit";

export const metadata = { title: "Scoreboard" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 10;
const VIEWS = [
  { value: "rank", label: "Rank list", icon: ListOrdered },
  { value: "campus", label: "By campus", icon: Building2 },
  { value: "role", label: "By job role", icon: BriefcaseBusiness },
] as const;
type View = (typeof VIEWS)[number]["value"];
type SP = { drive?: string; role?: string; campus?: string; q?: string; page?: string; view?: string };

const th = "border-r border-slate-200 px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 last:border-r-0";
const td = "border-r border-slate-200 px-3 py-3 align-top last:border-r-0";

export default async function ScoreboardPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("candidates.view");
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const view: View = VIEWS.some((v) => v.value === sp.view) ? (sp.view as View) : "rank";
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 100);
  const campus = (sp.campus ?? "").trim().slice(0, 200);

  // The chosen drive, or the newest drive that has students
  const driveSel = { id: true, name: true, code: true, status: true, _count: { select: { candidates: true } } } as const;
  const drive = sp.drive
    ? await prisma.drive.findUnique({ where: { id: sp.drive }, select: driveSel })
    : ((await prisma.drive.findFirst({ where: { status: { not: "ARCHIVED" }, candidates: { some: {} } }, orderBy: { createdAt: "desc" }, select: driveSel })) ??
      (await prisma.drive.findFirst({ where: { status: { not: "ARCHIVED" } }, orderBy: { createdAt: "desc" }, select: driveSel })));

  const roles = drive ? await prisma.driveRole.findMany({ where: { driveId: drive.id }, orderBy: { order: "asc" }, select: { id: true, title: true } }) : [];
  const role = roles.find((r) => r.id === sp.role);

  const where: Prisma.AttemptWhereInput = { state: "EVALUATED", percentage: { not: null }, candidate: { driveId: drive?.id ?? "-", ...(role ? { roleId: role.id } : {}) } };
  const attempts = drive
    ? await prisma.attempt.findMany({
        where,
        select: {
          id: true,
          percentage: true,
          totalScore: true,
          maxScore: true,
          sectionScores: true,
          recommendation: true,
          hrDecision: true,
          timeTakenSec: true,
          candidate: { select: { id: true, fullName: true, rollNumber: true, candidateCode: true, college: true, role: { select: { title: true } } } },
        },
        take: 20000,
      })
    : [];

  // Rank on the whole drive (or role) first; campus and search only filter, so a student's rank never changes with filters.
  const ranked = denseRank(attempts, (a) => a.percentage).sort(
    (a, b) => a.rank - b.rank || a.candidate.fullName.localeCompare(b.candidate.fullName, "en", { sensitivity: "base" }),
  );
  const campusStats = groupStats(ranked, (a) => a.candidate.college, (a) => a.percentage, (a) => a.recommendation, (a) => a.hrDecision);
  const roleStats = groupStats(ranked, (a) => a.candidate.role?.title ?? "Common test", (a) => a.percentage, (a) => a.recommendation, (a) => a.hrDecision);
  // With a campus filter, rank inside that campus too (the campus topper is 1st); the role / drive rank is shown beside it.
  const campusRank = campus
    ? new Map(denseRank(ranked.filter((a) => a.candidate.college.trim() === campus), (a) => a.percentage).map((r) => [r.id, r.rank]))
    : null;
  const filtered = ranked.filter(
    (a) =>
      (!campus || a.candidate.college.trim() === campus) &&
      (!q || [a.candidate.fullName, a.candidate.rollNumber, a.candidate.candidateCode ?? "", a.candidate.college].some((v) => v.toLowerCase().includes(q))),
  );
  const groups = view === "campus" ? campusStats : view === "role" ? roleStats : [];
  const groupRows = groups.filter((g) => !q || g.name.toLowerCase().includes(q));
  const total = view === "rank" ? filtered.length : groupRows.length;
  const rows = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const gRows = groupRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const titles = sectionTitles(ranked.map((a) => a.sectionScores as SectionScore[] | null));
  const toppers = ranked.filter((a) => a.rank === 1);
  const top = ranked[0];
  const avg = ranked.length ? ranked.reduce((x, a) => x + (a.percentage ?? 0), 0) / ranked.length : null;
  const qualified = ranked.filter((a) => a.recommendation === "QUALIFIED" || a.recommendation === "CONDITIONALLY_SELECTED").length;

  const base = { drive: drive?.id, role: role?.id, campus: campus || undefined, view: view === "rank" ? undefined : view };
  const href = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...base, q: sp.q || undefined, ...extra })) if (v) p.set(k, v);
    const s = p.toString();
    return `/console/scoreboard${s ? `?${s}` : ""}`;
  };
  const excel = drive ? `/api/export/candidates/xlsx?drive=${drive.id}${role ? `&role=${encodeURIComponent(role.title)}` : ""}` : null;
  const viewCount: Record<View, number> = { rank: ranked.length, campus: campusStats.length, role: roleStats.length };

  return (
    <>
      <PageHeader
        title="Scoreboard"
        description="Rank list for each drive, plus campus-wise and job-role-wise results. Same score = same rank."
        actions={
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <DrivePicker value={drive ? { id: drive.id, name: drive.name } : null} allowAll={false} allLabel="Choose a drive" clear={["role", "q", "campus", "view"]} />
            {excel && can(user.role, "candidates.export") && (
              <a href={excel} className="bg-gold-gradient inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-ink shadow-sm hover:brightness-105">
                <Download className="h-4 w-4" aria-hidden /> Excel
              </a>
            )}
          </div>
        }
      />

      {!drive ? (
        <Card>
          <EmptyState title="No drives yet" description="Create a recruitment drive first. Its rank list appears here once tests are evaluated." />
        </Card>
      ) : (
        <>
          {/* Drive banner + key numbers */}
          <section className="mb-5 overflow-hidden rounded-2xl border border-[#e6d9bf] bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-ink to-[#1d1b17] px-5 py-4 text-white">
              <div className="min-w-0">
                <p className="text-xs font-medium text-brand-300">{role ? `Job role · ${drive.name}` : "Drive"}</p>
                <h2 className="mt-0.5 truncate text-lg font-semibold sm:text-xl">{role ? role.title : drive.name}</h2>
                <p className="mt-0.5 truncate font-mono text-xs text-slate-400">/drive/{drive.code}</p>
              </div>
              <div className="flex items-center gap-3">
                <StatusBadge status={drive.status} />
                <span className="text-sm text-slate-300">
                  <b className="font-semibold tabular-nums text-white">{drive._count.candidates.toLocaleString("en-IN")}</b> registered
                </span>
              </div>
            </div>
            <dl className="grid grid-cols-2 divide-x divide-y divide-[#efe5d1] lg:grid-cols-4 lg:divide-y-0">
              <div className="px-5 py-4">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><Crown className="h-3.5 w-3.5 text-amber-500" aria-hidden /> Top score</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{top ? pct(top.percentage) : "—"}</dd>
                <p className="mt-0.5 truncate text-xs text-slate-500">
                  {toppers.length === 0 ? "No results yet" : toppers.length === 1 ? toppers[0].candidate.fullName : `${toppers.length} share 1st place`}
                </p>
              </div>
              <div className="px-5 py-4">
                <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-500"><Users className="h-3.5 w-3.5" aria-hidden /> Ranked students</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{ranked.length.toLocaleString("en-IN")}</dd>
                <p className="mt-0.5 text-xs text-slate-500">Evaluated tests only</p>
              </div>
              <div className="px-5 py-4">
                <dt className="text-xs font-medium text-slate-500">Average score</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">{avg == null ? "—" : pct(avg)}</dd>
                <p className="mt-0.5 text-xs text-slate-500">{titles.length} section{titles.length === 1 ? "" : "s"}</p>
              </div>
              <div className="px-5 py-4">
                <dt className="text-xs font-medium text-slate-500">Qualified</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-emerald-700">{qualified.toLocaleString("en-IN")}</dd>
                <p className="mt-0.5 text-xs text-slate-500">{ranked.length ? `${Math.round((qualified / ranked.length) * 100)}% of ranked · incl. conditional` : "—"}</p>
              </div>
            </dl>
          </section>

          <Card className="overflow-visible">
            {/* View tabs */}
            <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
              <nav aria-label="View" className="inline-flex w-fit flex-wrap rounded-lg bg-slate-100 p-1 text-sm">
                {VIEWS.filter((v) => v.value !== "role" || roles.length > 1).map((v) => {
                  const on = v.value === view;
                  return (
                    <Link
                      key={v.value}
                      href={href({ view: v.value === "rank" ? undefined : v.value, page: undefined, q: undefined })}
                      aria-current={on ? "page" : undefined}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors",
                        on ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200" : "text-slate-600 hover:text-slate-900",
                      )}
                    >
                      <v.icon className="h-4 w-4" aria-hidden /> {v.label}
                      <span className="rounded-full bg-slate-200/70 px-1.5 text-xs tabular-nums text-slate-600">{viewCount[v.value].toLocaleString("en-IN")}</span>
                    </Link>
                  );
                })}
              </nav>

              {/* Filters (plain GET form — works without JavaScript) */}
              <form method="get" className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center" key={JSON.stringify(sp)}>
          <AutoSubmit />
                <input type="hidden" name="drive" value={drive.id} />
                {view !== "rank" && <input type="hidden" name="view" value={view} />}
                <input
                  name="q"
                  defaultValue={sp.q ?? ""}
                  placeholder={view === "rank" ? "Name, roll no., ID or college" : view === "campus" ? "Search campus" : "Search job role"}
                  aria-label="Search"
                  className="col-span-2 h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 sm:w-64"
                />
                {roles.length > 1 && view !== "role" && (
                  <select name="role" defaultValue={role?.id ?? ""} aria-label="Job role" className="h-10 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm sm:w-44">
                    <option value="">All job roles</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>{r.title}</option>
                    ))}
                  </select>
                )}
                {view === "rank" && campusStats.length > 1 && (
                  <select name="campus" defaultValue={campus} aria-label="Campus" className="h-10 min-w-0 rounded-lg border border-slate-300 bg-white px-3 text-sm sm:w-48">
                    <option value="">All campuses</option>
                    {[...campusStats].sort((a, b) => a.name.localeCompare(b.name)).map((c) => (
                      <option key={c.name} value={c.name}>{c.name} ({c.students})</option>
                    ))}
                  </select>
                )}
                <button type="submit" className="h-10 rounded-lg bg-ink px-4 text-sm font-semibold text-brand-300 hover:bg-[#1f1d1a]">Apply</button>
              </form>
            </div>

            {(role || campus || sp.q) && (
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-[#fbf6ea] px-4 py-2 text-xs">
                <span className="text-slate-600">Filtered:</span>
                {role && <Chip href={href({ role: undefined, page: undefined })}>Role: {role.title}</Chip>}
                {campus && <Chip href={href({ campus: undefined, page: undefined })}>Campus: {campus}</Chip>}
                {sp.q && <Chip href={href({ q: undefined, page: undefined })}>“{sp.q}”</Chip>}
                {view === "rank" && (
                  <span className="text-slate-500">
                    {campus ? `Rank = position inside ${campus}; the small number is the rank in the whole ${role ? "role" : "drive"}.` : `Ranks stay as in the full ${role ? "role" : "drive"} list.`}
                  </span>
                )}
              </div>
            )}

            {view === "rank" ? (
              rows.length === 0 ? (
                <EmptyState
                  title={q || campus ? "No match" : "No results yet"}
                  description={q || campus ? "Nobody in this list matches the filters." : "Ranks appear once tests are submitted and evaluated."}
                />
              ) : (
                <div className="max-h-[70vh] overflow-auto overscroll-contain">
                  <table className="w-full border-collapse text-sm" style={{ minWidth: 980 + titles.length * 120 }}>
                    <thead className="sticky top-0 z-20 border-b border-slate-200 bg-[#f8f1e3]">
                      <tr>
                        <th className={cn(th, "sticky left-0 z-30 w-24 bg-[#f8f1e3] text-center")}>{campus ? "Campus rank" : "Rank"}</th>
                        <th className={cn(th, "sticky left-24 z-30 min-w-[220px] bg-[#f8f1e3]")}>Student</th>
                        <th className={th}>Campus</th>
                        {!role && roles.length > 0 && <th className={th}>Job role</th>}
                        <th className={cn(th, "text-right")}>Score</th>
                        <th className={cn(th, "w-40")}>Percentage</th>
                        {titles.map((t) => (
                          <th key={t} className={cn(th, "text-right normal-case")} title={t}>
                            <span className="block max-w-[140px] truncate">{t}</span>
                          </th>
                        ))}
                        <th className={cn(th, "text-right")}>Time</th>
                        <th className={th}>HR decision</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((a) => {
                        const secs = a.sectionScores as SectionScore[] | null;
                        const rank = campusRank?.get(a.id) ?? a.rank;
                        const podium = rank <= 3;
                        const bg = rank === 1 ? "bg-[#fbf3dc]" : "bg-white";
                        return (
                          <tr key={a.id} className={cn("border-b border-slate-200 last:border-b-0", rank === 1 && "bg-[#fbf3dc]")}>
                            <td className={cn(td, "sticky left-0 z-10 w-24 text-center", bg)}>
                              <span
                                className={cn(
                                  "inline-flex min-w-10 items-center justify-center gap-1 rounded-full px-2 py-0.5 font-semibold tabular-nums",
                                  rank === 1 ? "bg-amber-100 text-amber-900" : rank === 2 ? "bg-slate-100 text-slate-800" : rank === 3 ? "bg-orange-50 text-orange-900" : "text-slate-700",
                                )}
                              >
                                {rank === 1 ? <Trophy className="h-3.5 w-3.5" aria-hidden /> : podium ? <Medal className="h-3.5 w-3.5" aria-hidden /> : null}
                                {rank}
                              </span>
                              {campusRank && (
                                <span className="mt-1 block text-[11px] text-slate-500" title={`Rank in the whole ${role ? "role" : "drive"}`}>
                                  #{a.rank} in {role ? "role" : "drive"}
                                </span>
                              )}
                            </td>
                            <td className={cn(td, "sticky left-24 z-10", bg)}>
                              <Link href={`/console/candidates/${a.candidate.id}`} className="font-medium text-slate-900 hover:text-brand-700">
                                {a.candidate.fullName}
                              </Link>
                              <p className="text-xs text-slate-500">
                                {a.candidate.rollNumber}
                                {a.candidate.candidateCode ? ` · ${a.candidate.candidateCode}` : ""}
                              </p>
                            </td>
                            <td className={cn(td, "max-w-[220px] text-sm text-slate-700")}>
                              <Link href={href({ campus: a.candidate.college.trim(), page: undefined })} className="line-clamp-2 hover:text-brand-700" title={`Only ${a.candidate.college}`}>
                                {a.candidate.college}
                              </Link>
                            </td>
                            {!role && roles.length > 0 && <td className={cn(td, "text-sm")}>{a.candidate.role?.title ?? "—"}</td>}
                            <td className={cn(td, "whitespace-nowrap text-right tabular-nums")}>
                              {a.totalScore ?? "—"} <span className="text-slate-400">/ {a.maxScore ?? "—"}</span>
                            </td>
                            <td className={td}>
                              <PctBar value={a.percentage ?? 0} />
                            </td>
                            {titles.map((t) => {
                              const s = (secs ?? []).find((x) => x.title === t);
                              return (
                                <td key={t} className={cn(td, "whitespace-nowrap text-right tabular-nums")}>
                                  <span className={cn(s && !s.passed && "font-medium text-red-700")}>{sectionMarks(secs, t)}</span>
                                  {s && <span className="block text-[11px] text-slate-400">{pct(s.percentage)}</span>}
                                </td>
                              );
                            })}
                            <td className={cn(td, "whitespace-nowrap text-right text-xs tabular-nums text-slate-600")}>{a.timeTakenSec != null ? formatDuration(a.timeTakenSec) : "—"}</td>
                            <td className={td}><StatusBadge status={a.hrDecision} /></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )
            ) : gRows.length === 0 ? (
              <EmptyState title={q ? "No match" : "No results yet"} description={q ? "Try another search." : "Results appear once tests are submitted and evaluated."} />
            ) : (
              <GroupTable rows={gRows} offset={(page - 1) * PAGE_SIZE} label={view === "campus" ? "Campus" : "Job role"} best={groups[0]?.name} linkFor={(g) => (view === "campus" ? href({ view: undefined, campus: g.name, q: undefined, page: undefined }) : href({ view: undefined, role: roles.find((r) => r.title === g.name)?.id, q: undefined, page: undefined }))} />
            )}
            <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ ...base, q: sp.q || undefined }} />
          </Card>
          <p className="mt-3 text-xs text-slate-500">
            Ranked by percentage. Equal scores share a rank and are listed by name (A–Z). Red section marks = below that section’s cut-off. Campus and role summaries count evaluated tests only.
          </p>
        </>
      )}
    </>
  );
}

function Chip({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 rounded-full border border-[#e6d9bf] bg-white px-2.5 py-0.5 font-medium text-slate-700 hover:border-slate-400">
      {children} <X className="h-3 w-3" aria-hidden />
    </Link>
  );
}

function PctBar({ value }: { value: number }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div className="flex items-center gap-2">
      <span className="w-14 text-right font-semibold tabular-nums text-slate-900">{pct(value)}</span>
      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100" aria-hidden>
        <span className={cn("block h-full rounded-full", v >= 60 ? "bg-emerald-500" : v >= 40 ? "bg-amber-500" : "bg-red-400")} style={{ width: `${v}%` }} />
      </span>
    </div>
  );
}

function GroupTable({ rows, offset, label, best, linkFor }: { rows: GroupStat[]; offset: number; label: string; best?: string; linkFor: (g: GroupStat) => string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[960px] border-collapse text-sm">
        <thead className="border-b border-slate-200 bg-[#f8f1e3]">
          <tr>
            <th className={cn(th, "w-16 text-center")}>S.No</th>
            <th className={th}>{label}</th>
            <th className={cn(th, "text-right")}>Students</th>
            <th className={cn(th, "w-44")}>Average</th>
            <th className={cn(th, "text-right")}>Best</th>
            <th className={cn(th, "text-right")}>Qualified</th>
            <th className={cn(th, "text-right")}>Conditional</th>
            <th className={cn(th, "text-right")}>Not qualified</th>
            <th className={cn(th, "text-right")}>Selected by HR</th>
            <th className={cn(th, "text-right")}>View</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((g, i) => (
            <tr key={g.name} className="border-b border-slate-200 last:border-b-0 hover:bg-slate-50">
              <td className={cn(td, "text-center tabular-nums text-slate-500")}>{offset + i + 1}</td>
              <td className={td}>
                <span className="font-medium text-slate-900">{g.name}</span>
                {g.name === best && <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900"><Crown className="h-3 w-3" aria-hidden /> Best average</span>}
              </td>
              <td className={cn(td, "text-right tabular-nums")}>{g.students.toLocaleString("en-IN")}</td>
              <td className={td}><PctBar value={g.average} /></td>
              <td className={cn(td, "text-right tabular-nums")}>{pct(g.top)}</td>
              <td className={cn(td, "text-right tabular-nums font-medium text-emerald-700")}>{g.qualified}</td>
              <td className={cn(td, "text-right tabular-nums text-amber-700")}>{g.conditional}</td>
              <td className={cn(td, "text-right tabular-nums text-red-700")}>{g.notQualified}</td>
              <td className={cn(td, "text-right tabular-nums font-medium text-slate-900")}>{g.selected}</td>
              <td className={cn(td, "text-right")}>
                <Link href={linkFor(g)} className="text-sm font-medium text-brand-700 hover:underline">Rank list</Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
