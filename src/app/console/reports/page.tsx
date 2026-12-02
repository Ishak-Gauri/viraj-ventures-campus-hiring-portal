import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination, pageOf } from "@/components/pagination";
import { SearchBar } from "@/components/search-bar";

export const metadata = { title: "Drive reports" };

const PAGE_SIZE = 20;

export default async function ReportsIndex({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  await requireStaff("candidates.view");
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const q = (sp.q ?? "").trim();
  const where = q ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { code: { contains: q, mode: "insensitive" as const } }] } : {};
  const total = await prisma.drive.count({ where });
  const drives = await prisma.drive.findMany({
    where,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
    select: { id: true, name: true, status: true, _count: { select: { candidates: true } } },
  });
  return (
    <>
      <PageHeader title="Drive reports" description="Participation, score distribution, college-wise and question-level analytics." />
      <div className="mb-4"><SearchBar placeholder="Search drive" value={q} /></div>
      <Card>
        {drives.length === 0 ? (
          <EmptyState title="No drives yet" />
        ) : (
          <Table>
            <THead>
              <tr>
                <TH>Drive</TH>
                <TH>Status</TH>
                <TH className="text-right">Candidates</TH>
              </tr>
            </THead>
            <TBody>
              {drives.map((d) => (
                <TR key={d.id}>
                  <TD>
                    <Link href={`/console/reports/${d.id}`} className="font-medium text-slate-900 hover:text-brand-700">{d.name}</Link>
                  </TD>
                  <TD><StatusBadge status={d.status} /></TD>
                  <TD className="text-right tabular-nums">{d._count.candidates}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ q: q || undefined }} />
      </Card>
    </>
  );
}
