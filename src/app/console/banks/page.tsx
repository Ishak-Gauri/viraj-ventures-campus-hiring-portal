import Link from "next/link";
import { ArrowRight, FilePlus, Plus, Power, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/confirm-button";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { SearchBar } from "@/components/search-bar";
import { Pagination, pageOf } from "@/components/pagination";
import { formatDateTime } from "@/lib/utils";
import { RoleForm, RoleSettingsButton } from "./role-forms";
import { createRole, deleteRoleFromList, setRoleActive, updateRole } from "./actions";

export const metadata = { title: "Role banks" };
const PAGE_SIZE = 10;
const STATUSES = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
] as const;

export default async function BanksPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string; status?: string }> }) {
  await requireStaff("banks.manage");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const status = STATUSES.some((x) => x.value === sp.status) ? sp.status! : "all";
  const page = pageOf(sp.page);
  const byName = q ? { name: { contains: q, mode: "insensitive" as const } } : {};
  const where = { ...byName, ...(status === "active" ? { active: true } : status === "inactive" ? { active: false } : {}) };
  const [roles, total, unassigned, activeCount, inactiveCount] = await Promise.all([
    prisma.jobRole.findMany({
      where,
      // Latest first, stable order
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { _count: { select: { questions: true, assessments: true } } },
    }),
    prisma.jobRole.count({ where }),
    prisma.question.count({ where: { jobRoleId: null, status: { not: "ARCHIVED" } } }),
    prisma.jobRole.count({ where: { ...byName, active: true } }),
    prisma.jobRole.count({ where: { ...byName, active: false } }),
  ]);
  const approved = await prisma.question.groupBy({
    by: ["jobRoleId"],
    where: { jobRoleId: { in: roles.map((r) => r.id) }, status: "APPROVED" },
    _count: { _all: true },
  });
  const approvedBy = new Map(approved.map((a) => [a.jobRoleId, a._count._all]));
  const counts: Record<string, number> = { all: activeCount + inactiveCount, active: activeCount, inactive: inactiveCount };
  const tabHref = (v: string) => {
    const p = new URLSearchParams();
    if (q) p.set("q", q);
    if (v !== "all") p.set("status", v);
    const qs = p.toString();
    return `/console/banks${qs ? `?${qs}` : ""}`;
  };

  return (
    <>
      <PageHeader
        title="Role question banks"
        description="One bank per job role holds all its questions. Test papers draw their questions from a bank, and one bank can feed many tests."
      />
      {unassigned > 0 && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {unassigned} older question(s) have no job role. Open a role bank and use <b>Assign unassigned questions</b>, or edit them in the{" "}
          <Link href="/console/questions?role=none" className="font-medium underline">Question bank</Link>.
        </div>
      )}
      <details className="group mb-6 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card" open={counts.all === 0}>
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
          <span>
            <span className="flex items-center gap-2 font-semibold text-slate-900">
              <Plus className="h-4 w-4 text-brand-700 transition group-open:rotate-45" aria-hidden /> New role bank
            </span>
            <span className="mt-0.5 block text-sm text-slate-500">Names must be unique — e.g. Full-stack Developer, Data Analyst, Sales Executive.</span>
          </span>
        </summary>
        <div className="max-w-2xl border-t border-slate-200 px-5 py-5">
          <RoleForm action={createRole} />
        </div>
      </details>

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="w-full max-w-md">
            <SearchBar placeholder="Search job role" value={q} keep={{ status: status === "all" ? undefined : status }} />
          </div>
          <nav aria-label="Filter by status" className="inline-flex w-fit rounded-lg bg-slate-100 p-1 text-sm">
            {STATUSES.map((t) => (
              <Link
                key={t.value}
                href={tabHref(t.value)}
                aria-current={status === t.value ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
                  status === t.value ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.label}
                <span className="rounded-full bg-slate-200/70 px-1.5 text-xs tabular-nums text-slate-600">{counts[t.value].toLocaleString("en-IN")}</span>
              </Link>
            ))}
          </nav>
        </div>
        {roles.length === 0 ? (
          <EmptyState
            title={q ? `No role matches “${q}”` : status === "inactive" ? "No inactive roles" : "No job roles yet"}
            description={q || status !== "all" ? "Clear the search or the filter to see all roles." : "Create your first role bank above."}
          />
        ) : (
          <Table className="min-w-[960px] table-fixed">
            <colgroup>
              <col className="w-16" />
              <col />
              <col className="w-36" />
              <col className="w-28" />
              <col className="w-28" />
              <col className="w-[17.5rem]" />
            </colgroup>
            <THead>
              <tr>
                <TH className="text-center">S.No</TH>
                <TH>Job role</TH>
                <TH className="text-right">Questions</TH>
                <TH className="text-right">Test papers</TH>
                <TH>Status</TH>
                <TH className="text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {roles.map((r, i) => {
                const ok = approvedBy.get(r.id) ?? 0;
                return (
                  <TR key={r.id} className={r.active ? undefined : "text-slate-500"}>
                    <TD className="text-center tabular-nums text-slate-500">{(page - 1) * PAGE_SIZE + i + 1}</TD>
                    <TD>
                      <Link href={`/console/banks/${r.id}`} className="font-semibold text-slate-900 hover:text-brand-700">{r.name}</Link>
                      <p className="mt-0.5 text-xs text-slate-500">Created {formatDateTime(r.createdAt)}</p>
                    </TD>
                    <TD className="text-right text-sm">
                      <span className={`font-semibold tabular-nums ${ok ? "text-emerald-700" : "text-slate-400"}`}>{ok}</span>
                      <span className="text-slate-500"> approved</span>
                      <p className="text-xs tabular-nums text-slate-500">{r._count.questions} in total</p>
                    </TD>
                    <TD className="text-right tabular-nums">
                      {r._count.assessments ? (
                        <Link href={`/console/assessments?role=${r.id}`} className="font-medium text-brand-700 hover:underline" title="See test papers from this bank">
                          {r._count.assessments}
                        </Link>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </TD>
                    <TD>{r.active ? <StatusBadge status="ACTIVE" /> : <Badge tone="slate">Inactive</Badge>}</TD>
                    <TD className="text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/console/banks/${r.id}`}
                          className="inline-flex h-8 items-center gap-1 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Open <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                        <RowMenu role={r} deletable={!r._count.questions && !r._count.assessments} />
                      </div>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ q: q || undefined, status: status === "all" ? undefined : status }} alwaysShowControls />
      </Card>
    </>
  );
}

/** Row actions as icon buttons (each has a tooltip): new test paper, rename, make active / inactive, delete. */
function RowMenu({
  role,
  deletable,
}: {
  role: { id: string; name: string; active: boolean; _count: { questions: number; assessments: number } };
  deletable: boolean;
}) {
  const icon = "grid h-8 w-8 place-items-center rounded-md text-slate-500 transition-colors";
  return (
    <>
      <Link href={`/console/assessments/new?role=${role.id}`} className={`${icon} hover:bg-slate-100 hover:text-slate-900`} title="New test paper from this bank" aria-label={`New test paper for ${role.name}`}>
        <FilePlus className="h-4 w-4" />
      </Link>
      <RoleSettingsButton compact action={updateRole.bind(null, role.id)} values={{ name: role.name, active: role.active }} />
      <form action={setRoleActive.bind(null, role.id, !role.active)}>
        <button
          className={`${icon} ${role.active ? "hover:bg-amber-50 hover:text-amber-700" : "text-emerald-600 hover:bg-emerald-50"}`}
          title={role.active ? "Make inactive (hide from pickers)" : "Make active"}
          aria-label={role.active ? `Make ${role.name} inactive` : `Make ${role.name} active`}
        >
          <Power className="h-4 w-4" />
        </button>
      </form>
      <form action={deleteRoleFromList.bind(null, role.id)}>
        <ConfirmButton
          message={
            deletable
              ? `Delete the role "${role.name}"?`
              : `Delete the role "${role.name}"?\n\n• Its ${role._count.questions} question(s): unused ones are deleted, ones already used in a test are kept as inactive (so old results stay correct).\n• Its ${role._count.assessments} test(s) are kept but will have no job role.\n\nThis cannot be undone.`
          }
          className={`${icon} hover:bg-red-50 hover:text-red-600`}
        >
          <Trash2 className="h-4 w-4" aria-label={`Delete ${role.name}`} />
        </ConfirmButton>
      </form>
    </>
  );
}
