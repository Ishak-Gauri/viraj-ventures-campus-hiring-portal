import Link from "next/link";
import { ArrowRight, Plus, Trash2 } from "lucide-react";
import { ConfirmButton } from "@/components/confirm-button";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { SearchBar } from "@/components/search-bar";
import { Pagination, pageOf } from "@/components/pagination";
import { RoleForm } from "./role-forms";
import { createRole, deleteRoleFromList, setRoleActive } from "./actions";

export const metadata = { title: "Role banks" };
const PAGE_SIZE = 7;

export default async function BanksPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  await requireStaff("banks.manage");
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const page = pageOf(sp.page);
  const where = q ? { name: { contains: q, mode: "insensitive" as const } } : {};
  const [roles, total, unassigned] = await Promise.all([
    prisma.jobRole.findMany({
      where,
      orderBy: [{ active: "desc" }, { name: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { _count: { select: { questions: true, assessments: true } } },
    }),
    prisma.jobRole.count({ where }),
    prisma.question.count({ where: { jobRoleId: null, status: { not: "ARCHIVED" } } }),
  ]);
  const approved = await prisma.question.groupBy({
    by: ["jobRoleId"],
    where: { jobRoleId: { in: roles.map((r) => r.id) }, status: "APPROVED" },
    _count: { _all: true },
  });
  const approvedBy = new Map(approved.map((a) => [a.jobRoleId, a._count._all]));

  return (
    <>
      <PageHeader
        title="Role question banks"
        description="A role bank is the store of ALL questions for one job role (e.g. 60 QA questions). Test papers pick from it — one bank can feed many tests (e.g. Round 1, Round 2)."
      />
      {unassigned > 0 && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {unassigned} older question(s) have no job role. Open a role bank and use <b>Assign unassigned questions</b>, or edit them in the{" "}
          <Link href="/console/questions?role=none" className="font-medium underline">Question bank</Link>.
        </div>
      )}
      <details className="group mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" open={roles.length === 0}>
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 font-semibold text-slate-900 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
          <Plus className="h-4 w-4 text-brand-700 transition group-open:rotate-45" aria-hidden /> New role bank
          <span className="text-sm font-normal text-slate-500">e.g. Full-stack Developer, Data Analyst, Sales Executive</span>
        </summary>
        <div className="max-w-2xl border-t border-slate-200 px-5 py-5">
          <RoleForm action={createRole} />
        </div>
      </details>

      <Card>
        <div className="border-b border-slate-200 px-5 py-3">
          <div className="max-w-xl">
            <SearchBar placeholder="Search job role" value={q} />
          </div>
        </div>
        {roles.length === 0 ? (
          <EmptyState title={q ? `No role matches “${q}”` : "No job roles yet"} description="Create your first role bank above." />
        ) : (
          <Table className="min-w-[860px] table-fixed">
            <colgroup>
              <col />
              <col className="w-36" />
              <col className="w-24" />
              <col className="w-40" />
              <col className="w-44" />
            </colgroup>
            <THead>
              <tr>
                <TH>Job role</TH>
                <TH>Questions</TH>
                <TH className="text-right">Tests</TH>
                <TH>Status</TH>
                <TH className="text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {roles.map((r) => {
                const deletable = !r._count.questions && !r._count.assessments;
                return (
                  <TR key={r.id} className={r.active ? undefined : "opacity-70"}>
                    <TD>
                      <Link href={`/console/banks/${r.id}`} className="font-semibold text-slate-900 hover:text-brand-700">{r.name}</Link>
                      {r.description && (
                        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-slate-500" title={r.description}>
                          {r.description}
                        </p>
                      )}
                    </TD>
                    <TD className="text-sm">
                      <span className="font-semibold tabular-nums text-emerald-700">{approvedBy.get(r.id) ?? 0}</span>
                      <span className="text-slate-500"> approved</span>
                      <p className="text-xs text-slate-500">{r._count.questions} in total</p>
                    </TD>
                    <TD className="text-right tabular-nums">{r._count.assessments}</TD>
                    <TD>
                      <div className="flex flex-col items-start gap-1.5">
                        {r.active ? <StatusBadge status="ACTIVE" /> : <Badge tone="slate">Inactive</Badge>}
                        <form action={setRoleActive.bind(null, r.id, !r.active)}>
                          <button
                            className={
                              r.active
                                ? "h-7 rounded-md border border-slate-300 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                : "h-7 rounded-md border border-emerald-200 bg-white px-2 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50"
                            }
                          >
                            {r.active ? "Make inactive" : "Make active"}
                          </button>
                        </form>
                      </div>
                    </TD>
                    <TD className="text-right">
                      <div className="inline-flex items-center gap-2">
                        <Link href={`/console/banks/${r.id}`} className="inline-flex items-center gap-1 whitespace-nowrap text-sm font-medium text-brand-700 hover:underline">
                          Open <ArrowRight className="h-4 w-4" />
                        </Link>
                        <form action={deleteRoleFromList.bind(null, r.id)}>
                          <ConfirmButton
                            message={
                              deletable
                                ? `Delete the role "${r.name}"?`
                                : `Delete the role "${r.name}"?\n\n• Its ${r._count.questions} question(s): unused ones are deleted, ones already used in a test are kept as inactive (so old results stay correct).\n• Its ${r._count.assessments} test(s) are kept but will have no job role.\n\nThis cannot be undone.`
                            }
                            className="inline-grid h-8 w-8 place-items-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" aria-label="Delete role" />
                          </ConfirmButton>
                        </form>
                      </div>
                    </TD>
                  </TR>
                );
              })}
            </TBody>
          </Table>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ q: q || undefined }} />
      </Card>
    </>
  );
}
