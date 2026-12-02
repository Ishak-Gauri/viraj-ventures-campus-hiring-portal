import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { SearchBar } from "@/components/search-bar";
import { Pagination, pageOf } from "@/components/pagination";
import { RoleForm } from "./role-forms";
import { createRole } from "./actions";

export const metadata = { title: "Role banks" };
const PAGE_SIZE = 20;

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
        title="Role banks"
        description="Each job role has its own question bank. Assessments for a role can only use that role's questions."
      />
      {unassigned > 0 && (
        <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {unassigned} older question(s) have no job role. Open a role bank and use <b>Assign unassigned questions</b>, or edit them in the{" "}
          <Link href="/console/questions?role=none" className="font-medium underline">Question bank</Link>.
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <div className="border-b border-slate-200 px-5 py-3">
            <SearchBar placeholder="Search job role" value={q} />
          </div>
          {roles.length === 0 ? (
            <EmptyState title={q ? `No role matches “${q}”` : "No job roles yet"} description="Create your first role bank on the right." />
          ) : (
            <Table className="min-w-[720px]">
              <THead>
                <tr>
                  <TH>Job role</TH>
                  <TH className="text-right">Approved</TH>
                  <TH className="text-right">All questions</TH>
                  <TH className="text-right">Assessments</TH>
                  <TH>Status</TH>
                  <TH />
                </tr>
              </THead>
              <TBody>
                {roles.map((r) => (
                  <TR key={r.id}>
                    <TD>
                      <Link href={`/console/banks/${r.id}`} className="font-semibold text-slate-900 hover:text-brand-700">{r.name}</Link>
                      {r.description && <p className="mt-0.5 text-xs text-slate-500">{r.description}</p>}
                    </TD>
                    <TD className="text-right font-semibold tabular-nums text-emerald-700">{approvedBy.get(r.id) ?? 0}</TD>
                    <TD className="text-right tabular-nums">{r._count.questions}</TD>
                    <TD className="text-right tabular-nums">{r._count.assessments}</TD>
                    <TD>{r.active ? <StatusBadge status="ACTIVE" /> : <Badge tone="slate">Inactive</Badge>}</TD>
                    <TD className="text-right">
                      <Link href={`/console/banks/${r.id}`} className="inline-flex items-center gap-1 whitespace-nowrap text-sm font-medium text-brand-700 hover:underline">
                        Open bank <ArrowRight className="h-4 w-4" />
                      </Link>
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ q: q || undefined }} />
        </Card>
        <Card>
          <CardHeader title="New role bank" description="e.g. Full-stack Developer, Data Analyst, Sales Executive." />
          <CardBody>
            <RoleForm action={createRole} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
