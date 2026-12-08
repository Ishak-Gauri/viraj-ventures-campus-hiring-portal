import Link from "next/link";
import { Building2, CalendarDays, ExternalLink, GraduationCap, Mail, Phone, PlusCircle, Trash2, Users } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Pagination, pageOf } from "@/components/pagination";
import { SearchBar } from "@/components/search-bar";
import { ConfirmButton } from "@/components/confirm-button";
import { cn, formatDateTime } from "@/lib/utils";
import { CAMPUS_STATUSES, modeLabel, statusLabel } from "@/lib/campus-request";
import { deleteCampusRequest, updateCampusRequest } from "./actions";

export const metadata = { title: "Campus requests" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 10;
const TONE: Record<string, "amber" | "violet" | "green" | "slate"> = { NEW: "amber", CONTACTED: "violet", SCHEDULED: "green", CLOSED: "slate" };

export default async function CampusRequestsPage({ searchParams }: { searchParams: Promise<{ status?: string; q?: string; page?: string; open?: string }> }) {
  await requireStaff("drives.manage");
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const status = CAMPUS_STATUSES.some((s) => s.value === sp.status) ? sp.status : undefined;
  const q = (sp.q ?? "").trim();
  const where: Prisma.CampusRequestWhereInput = {
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { collegeName: { contains: q, mode: "insensitive" } },
            { city: { contains: q, mode: "insensitive" } },
            { state: { contains: q, mode: "insensitive" } },
            { coordinatorName: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { phone: { contains: q } },
          ],
        }
      : {}),
  };
  const [counts, total, rows] = await Promise.all([
    prisma.campusRequest.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.campusRequest.count({ where }),
    prisma.campusRequest.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);
  const countOf = (s?: string) => (s ? (counts.find((c) => c.status === s)?._count._all ?? 0) : counts.reduce((a, c) => a + c._count._all, 0));
  const tabHref = (s?: string) => {
    const p = new URLSearchParams();
    if (s) p.set("status", s);
    if (q) p.set("q", q);
    return `?${p.toString()}`;
  };

  return (
    <>
      <PageHeader
        title="Campus requests"
        description="Colleges that asked for a campus drive from the public form. Call the coordinator, update the status, and create the drive in one click."
        actions={
          <a href="/campus-drive-request" target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
            <ExternalLink className="h-4 w-4" /> Open public form
          </a>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label="Status">
        {[{ value: undefined, label: "All" }, ...CAMPUS_STATUSES].map((t) => {
          const active = status === t.value;
          return (
            <Link
              key={t.label}
              role="tab"
              aria-selected={active}
              href={tabHref(t.value)}
              className={cn("inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium", active ? "bg-slate-900 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50")}
            >
              {t.label}
              <span className={cn("rounded-md px-1.5 text-xs tabular-nums", active ? "bg-white/20" : "bg-slate-100")}>{countOf(t.value)}</span>
            </Link>
          );
        })}
      </div>
      <div className="mb-4 max-w-xl">
        <SearchBar placeholder="Search college, city, coordinator, e-mail or phone" value={q} />
      </div>

      <Card>
        {rows.length === 0 ? (
          <EmptyState
            title={q || status ? "No matching requests" : "No campus requests yet"}
            description={q || status ? undefined : "When a placement coordinator fills the public form, it shows up here and is e-mailed to the recruitment team."}
          />
        ) : (
          <div className="max-h-[70vh] divide-y divide-slate-200 overflow-y-auto overscroll-contain">
            {rows.map((r) => (
              <details key={r.id} open={sp.open === r.id} className="group">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 hover:bg-slate-50 marker:hidden">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-50 ring-1 ring-brand-200">
                    <Building2 className="h-5 w-5 text-brand-700" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-slate-900">{r.collegeName}</span>
                    <span className="block truncate text-xs text-slate-500">
                      {r.city}, {r.state} · {r.coordinatorName} ({r.designation}) · {formatDateTime(r.createdAt)}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 text-sm tabular-nums text-slate-700">
                    <Users className="h-4 w-4 text-slate-400" aria-hidden /> {r.studentsCount}
                  </span>
                  <Badge tone={TONE[r.status] ?? "slate"}>{statusLabel(r.status)}</Badge>
                  <span className="font-mono text-xs text-slate-400">#{r.id.slice(-6).toUpperCase()}</span>
                </summary>

                <div className="grid gap-6 border-t border-slate-100 bg-slate-50/60 px-5 py-5 lg:grid-cols-[minmax(0,1fr)_340px]">
                  <div className="space-y-4 text-sm">
                    <div className="flex flex-wrap gap-2">
                      <a href={`tel:${r.phone}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink px-3 text-xs font-semibold text-brand-300 hover:brightness-125">
                        <Phone className="h-3.5 w-3.5" /> {r.phone}
                      </a>
                      <a href={`mailto:${r.email}`} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50">
                        <Mail className="h-3.5 w-3.5" /> {r.email}
                      </a>
                      {r.website && (
                        <a href={r.website} target="_blank" rel="noreferrer noopener" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50">
                          <ExternalLink className="h-3.5 w-3.5" /> Website
                        </a>
                      )}
                    </div>
                    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                      {[
                        [GraduationCap, "Courses", r.courses],
                        [CalendarDays, "Passing-out year(s)", r.graduationYears],
                        [CalendarDays, "Preferred dates", r.preferredDates ?? "—"],
                        [Building2, "Drive mode", modeLabel(r.mode)],
                        [Users, "Roles of interest", r.rolesInterested ?? "—"],
                      ].map(([Icon, k, v]) => {
                        const I = Icon as typeof Building2;
                        return (
                          <div key={k as string}>
                            <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                              <I className="h-3.5 w-3.5" aria-hidden /> {k as string}
                            </dt>
                            <dd className="mt-0.5 break-words text-slate-800">{v as string}</dd>
                          </div>
                        );
                      })}
                    </dl>
                    {r.message && (
                      <div>
                        <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Message</p>
                        <p className="mt-1 whitespace-pre-line rounded-lg border border-slate-200 bg-white p-3 text-slate-800">{r.message}</p>
                      </div>
                    )}
                  </div>

                  <div className="space-y-3">
                    <form action={updateCampusRequest.bind(null, r.id)} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                      <label className="block text-xs font-medium uppercase tracking-wide text-slate-500" htmlFor={`st-${r.id}`}>
                        Status
                      </label>
                      <select id={`st-${r.id}`} name="status" defaultValue={r.status} className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm">
                        {CAMPUS_STATUSES.map((s) => (
                          <option key={s.value} value={s.value}>{s.label}</option>
                        ))}
                      </select>
                      <label className="block text-xs font-medium uppercase tracking-wide text-slate-500" htmlFor={`nt-${r.id}`}>
                        Private note
                      </label>
                      <textarea
                        id={`nt-${r.id}`}
                        name="adminNote"
                        rows={3}
                        defaultValue={r.adminNote ?? ""}
                        placeholder="e.g. Called on 9 Dec, drive fixed for 15 Jan"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                      <button className="h-9 w-full rounded-lg bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800">Save</button>
                    </form>
                    <Link
                      href={`/console/drives/new?from=${r.id}`}
                      className="bg-gold-gradient flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold text-ink shadow-sm hover:brightness-105"
                    >
                      <PlusCircle className="h-4 w-4" /> Create drive for this college
                    </Link>
                    <form action={deleteCampusRequest.bind(null, r.id)}>
                      <ConfirmButton
                        message={`Delete the request from ${r.collegeName}? This cannot be undone.`}
                        className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" /> Delete request
                      </ConfirmButton>
                    </form>
                  </div>
                </div>
              </details>
            ))}
          </div>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ status, q: q || undefined }} />
      </Card>
    </>
  );
}
