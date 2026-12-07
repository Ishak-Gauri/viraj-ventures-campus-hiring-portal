import Link from "next/link";
import { Crown, Download, Medal, Trophy } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { TBody, TD, TH, TR } from "@/components/ui/table";
import { Pagination, pageOf } from "@/components/pagination";
import { SearchBar } from "@/components/search-bar";
import { DriveFilter } from "@/components/drive-filter";
import { cn, formatDuration, pct } from "@/lib/utils";
import { denseRank, sectionMarks, sectionTitles } from "@/lib/leaderboard";
import type { SectionScore } from "@/lib/types";

export const metadata = { title: "Scoreboard" };
export const dynamic = "force-dynamic";

const SIZES = [10, 25, 50, 100];

type SP = { drive?: string; role?: string; q?: string; page?: string; size?: string };

export default async function ScoreboardPage({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireStaff("candidates.view");
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const size = SIZES.includes(Number(sp.size)) ? Number(sp.size) : 10;
  const q = (sp.q ?? "").trim().toLowerCase();

  const drives = await prisma.drive.findMany({
    where: { status: { not: "ARCHIVED" } },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, _count: { select: { candidates: true } } },
  });
  // Default: the newest drive that has candidates
  const driveId = sp.drive && drives.some((d) => d.id === sp.drive) ? sp.drive : (drives.find((d) => d._count.candidates > 0) ?? drives[0])?.id;
  const drive = drives.find((d) => d.id === driveId);

  const roles = driveId
    ? await prisma.driveRole.findMany({ where: { driveId }, orderBy: { order: "asc" }, select: { id: true, title: true } })
    : [];
  const role = roles.find((r) => r.id === sp.role);

  const attempts = driveId
    ? await prisma.attempt.findMany({
        where: { state: "EVALUATED", percentage: { not: null }, candidate: { driveId, ...(role ? { roleId: role.id } : {}) } },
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

  // Rank on the whole drive (or role) first, then search and page — so ranks never change with filters.
  const ranked = denseRank(attempts, (a) => a.percentage).sort((a, b) => a.rank - b.rank || (a.timeTakenSec ?? 1e9) - (b.timeTakenSec ?? 1e9));
  const filtered = q
    ? ranked.filter((a) =>
        [a.candidate.fullName, a.candidate.rollNumber, a.candidate.candidateCode ?? "", a.candidate.college].some((v) => v.toLowerCase().includes(q)),
      )
    : ranked;
  const rows = filtered.slice((page - 1) * size, page * size);
  const titles = sectionTitles(ranked.map((a) => a.sectionScores as SectionScore[] | null));
  const toppers = ranked.filter((a) => a.rank === 1);
  const top = ranked[0];
  const avg = ranked.length ? ranked.reduce((x, a) => x + (a.percentage ?? 0), 0) / ranked.length : null;

  const params = { drive: driveId, role: role?.id, q: sp.q, size: String(size) };
  const href = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, ...extra })) if (v) p.set(k, v);
    return `?${p.toString()}`;
  };
  const excel = driveId ? `/api/export/candidates/xlsx?drive=${driveId}${role ? `&role=${encodeURIComponent(role.title)}` : ""}` : null;

  return (
    <>
      <PageHeader
        title="Scoreboard"
        description="Rank list for each drive. Same score = same rank (e.g. everyone with the top score is 1st). Section-wise marks for every candidate."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <DriveFilter drives={drives} value={driveId} allLabel="Choose a drive" clear={["role", "q"]} />
            {excel && can(user.role, "candidates.export") && (
              <a href={excel} className="bg-gold-gradient inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-ink shadow-sm hover:brightness-105">
                <Download className="h-4 w-4" /> Excel
              </a>
            )}
          </div>
        }
      />

      {!drive ? (
        <Card>
          <EmptyState title="No drives yet" description="Create a recruitment drive first." />
        </Card>
      ) : (
        <>
          {/* Role tabs */}
          {roles.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Job role">
              {[{ id: "", title: "All roles" }, ...roles].map((r) => {
                const active = (role?.id ?? "") === r.id;
                return (
                  <Link
                    key={r.id || "all"}
                    role="tab"
                    aria-selected={active}
                    href={href({ role: r.id || undefined, page: undefined })}
                    className={cn(
                      "rounded-lg px-3 py-1.5 text-sm font-medium",
                      active ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50",
                    )}
                  >
                    {r.title}
                  </Link>
                );
              })}
            </div>
          )}

          {/* Summary */}
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl bg-ink p-4 text-white shadow-lg">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-300">
                <Crown className="h-3.5 w-3.5" aria-hidden /> Top score
              </p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{top ? pct(top.percentage) : "—"}</p>
              <p className="mt-0.5 truncate text-xs text-slate-300">
                {toppers.length === 0 ? "No results yet" : toppers.length === 1 ? toppers[0].candidate.fullName : `${toppers.length} candidates share 1st place`}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">Ranked candidates</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{ranked.length}</p>
              <p className="mt-0.5 text-xs text-slate-500">{role ? role.title : drive.name} · evaluated tests only</p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">Average score</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">{avg == null ? "—" : pct(avg)}</p>
              <p className="mt-0.5 text-xs text-slate-500">{titles.length} section(s)</p>
            </div>
          </div>

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="w-full max-w-md">
              <SearchBar placeholder="Search name, roll number, ID or college" value={sp.q ?? ""} />
            </div>
            <div className="flex items-center gap-1.5 text-sm text-slate-600">
              Show
              {SIZES.map((n) => (
                <Link
                  key={n}
                  href={href({ size: String(n), page: undefined })}
                  className={cn("rounded-md px-2 py-1 tabular-nums", n === size ? "bg-slate-900 text-white" : "ring-1 ring-slate-200 hover:bg-slate-50")}
                >
                  {n}
                </Link>
              ))}
              per page
            </div>
          </div>

          <Card>
            {rows.length === 0 ? (
              <EmptyState
                title={q ? "No match" : "No results yet"}
                description={q ? `Nobody in this list matches “${sp.q}”.` : "Ranks appear once tests are submitted and evaluated."}
              />
            ) : (
              <div className="max-h-[65vh] overflow-auto overscroll-contain">
                <table className="w-full border-collapse text-left text-sm" style={{ minWidth: 820 + titles.length * 120 }}>
                  <thead className="sticky top-0 z-20 border-b-2 border-slate-300 bg-slate-100 text-xs uppercase tracking-wide text-slate-600">
                    <tr>
                      <TH className="sticky left-0 z-30 w-20 bg-slate-100 text-center">Rank</TH>
                      <TH className="sticky left-20 z-30 bg-slate-100">Candidate</TH>
                      {!role && roles.length > 0 && <TH>Role</TH>}
                      <TH className="text-right">Score</TH>
                      <TH className="text-right">%</TH>
                      {titles.map((t) => (
                        <TH key={t} className="text-right normal-case" title={t}>
                          <span className="block max-w-[140px] truncate">{t}</span>
                        </TH>
                      ))}
                      <TH className="text-right">Time</TH>
                      <TH>Result</TH>
                      <TH>HR decision</TH>
                    </tr>
                  </thead>
                  <TBody>
                    {rows.map((a) => {
                      const secs = a.sectionScores as SectionScore[] | null;
                      const medal = a.rank === 1 ? "text-amber-500" : a.rank === 2 ? "text-slate-400" : a.rank === 3 ? "text-orange-700" : "";
                      return (
                        <TR key={a.id} className={a.rank === 1 ? "bg-amber-50/60" : undefined}>
                          <TD className={cn("sticky left-0 z-10 w-20 text-center", a.rank === 1 ? "bg-amber-50" : "bg-white")}>
                            <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-slate-900">
                              {a.rank === 1 ? <Trophy className={cn("h-4 w-4", medal)} aria-hidden /> : a.rank <= 3 ? <Medal className={cn("h-4 w-4", medal)} aria-hidden /> : null}
                              {a.rank}
                            </span>
                            {a.tied && <span className="block text-[10px] font-medium uppercase text-slate-400">tie</span>}
                          </TD>
                          <TD className={cn("sticky left-20 z-10", a.rank === 1 ? "bg-amber-50" : "bg-white")}>
                            <Link href={`/console/candidates/${a.candidate.id}`} className="font-medium text-slate-900 hover:text-brand-700">
                              {a.candidate.fullName}
                            </Link>
                            <p className="text-xs text-slate-500">
                              {a.candidate.rollNumber} · {a.candidate.college}
                              {a.candidate.candidateCode ? ` · ${a.candidate.candidateCode}` : ""}
                            </p>
                          </TD>
                          {!role && roles.length > 0 && <TD className="text-sm">{a.candidate.role?.title ?? "—"}</TD>}
                          <TD className="whitespace-nowrap text-right tabular-nums">
                            {a.totalScore ?? "—"} / {a.maxScore ?? "—"}
                          </TD>
                          <TD className="text-right font-semibold tabular-nums">{pct(a.percentage)}</TD>
                          {titles.map((t) => {
                            const s = (secs ?? []).find((x) => x.title === t);
                            return (
                              <TD key={t} className="whitespace-nowrap text-right tabular-nums">
                                <span className={cn(s && !s.passed && "text-red-700")}>{sectionMarks(secs, t)}</span>
                                {s && <span className="block text-[11px] text-slate-400">{pct(s.percentage)}</span>}
                              </TD>
                            );
                          })}
                          <TD className="whitespace-nowrap text-right text-xs tabular-nums text-slate-600">{a.timeTakenSec != null ? formatDuration(a.timeTakenSec) : "—"}</TD>
                          <TD><StatusBadge status={a.recommendation} /></TD>
                          <TD><StatusBadge status={a.hrDecision} /></TD>
                        </TR>
                      );
                    })}
                  </TBody>
                </table>
              </div>
            )}
            <Pagination page={page} pageSize={size} total={filtered.length} params={params} />
          </Card>
          <p className="mt-3 text-xs text-slate-500">
            Ranked by percentage. Equal scores share a rank and are listed by time taken (faster first). Red section marks = below that section’s cut-off.
          </p>
        </>
      )}
    </>
  );
}
