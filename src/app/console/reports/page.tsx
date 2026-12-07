import Link from "next/link";
import { BarChart3, Trash2 } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { TBody, TD, TH, TR } from "@/components/ui/table";
import { Pagination, pageOf } from "@/components/pagination";
import { SearchBar } from "@/components/search-bar";
import { ConfirmButton } from "@/components/confirm-button";
import { formatDateTime } from "@/lib/utils";
import { driveDelete } from "../questions/by-drive/actions";

export const metadata = { title: "Drive reports" };

const PAGE_SIZE = 10;

export default async function ReportsIndex({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  const user = await requireStaff("candidates.view");
  const canDelete = can(user.role, "drives.manage");
  const canDeleteAll = can(user.role, "candidates.delete");
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const q = (sp.q ?? "").trim();
  const where = q ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { code: { contains: q, mode: "insensitive" as const } }] } : {};
  const [total, drives] = await Promise.all([
    prisma.drive.count({ where }),
    prisma.drive.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, name: true, code: true, status: true, createdAt: true, _count: { select: { candidates: true } } },
    }),
  ]);

  return (
    <>
      <PageHeader title="Drive reports" description="Participation, score distribution, college-wise and question-level analytics." />
      <div className="mb-4 max-w-xl">
        <SearchBar placeholder="Search drive name or link" value={q} />
      </div>
      <Card>
        {drives.length === 0 ? (
          <EmptyState title={q ? "No drives found" : "No drives yet"} description={q ? `Nothing matches “${q}”.` : undefined} />
        ) : (
          <div className="max-h-[65vh] overflow-auto overscroll-contain">
            <table className="w-full min-w-[760px] border-collapse text-left text-sm">
              <thead className="sticky top-0 z-10 border-b-2 border-slate-300 bg-slate-100 text-xs uppercase tracking-wide text-slate-600">
                <tr>
                  <TH>Drive</TH>
                  <TH>Status</TH>
                  <TH className="text-right">Candidates</TH>
                  <TH>Created</TH>
                  <TH className="text-right">Actions</TH>
                </tr>
              </thead>
              <TBody>
                {drives.map((d) => {
                  const n = d._count.candidates;
                  const deletable = canDelete && (n === 0 || canDeleteAll);
                  return (
                    <TR key={d.id}>
                      <TD>
                        <Link href={`/console/reports/${d.id}`} className="font-medium text-slate-900 hover:text-brand-700">
                          {d.name}
                        </Link>
                        <p className="text-xs text-slate-500">/drive/{d.code}</p>
                      </TD>
                      <TD><StatusBadge status={d.status} /></TD>
                      <TD className="text-right tabular-nums">{n}</TD>
                      <TD className="whitespace-nowrap text-slate-600">{formatDateTime(d.createdAt)}</TD>
                      <TD>
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            href={`/console/reports/${d.id}`}
                            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <BarChart3 className="h-3.5 w-3.5" aria-hidden /> View report
                          </Link>
                          {deletable && (
                            <form action={driveDelete.bind(null, d.id, n > 0)}>
                              <ConfirmButton
                                message={
                                  n === 0
                                    ? `Delete drive "${d.name}"? Its job roles are removed; tests and questions are kept.`
                                    : `Delete drive "${d.name}" AND its ${n} candidate(s) with their answers and report? This cannot be undone.`
                                }
                                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden /> Delete
                              </ConfirmButton>
                            </form>
                          )}
                        </div>
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </table>
          </div>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ q: q || undefined }} />
      </Card>
    </>
  );
}
