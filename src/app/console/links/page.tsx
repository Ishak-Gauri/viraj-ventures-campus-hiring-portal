import Link from "next/link";
import type { DriveStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CopyLink } from "@/components/copy-link";
import { SearchBar } from "@/components/search-bar";
import { Pagination, pageOf } from "@/components/pagination";
import { formatDateTime } from "@/lib/utils";
import { driveLive } from "@/lib/drive-live";

export const metadata = { title: "Test links" };
const PAGE_SIZE = 20;

/** HR's page to copy and send each drive's candidate link. */
export default async function LinksPage({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  const user = await requireStaff("links.view");
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const q = (sp.q ?? "").trim();
  const where: Prisma.DriveWhereInput = {
    status: { in: ["OPEN", "DRAFT", "CLOSED"] as DriveStatus[] },
    ...(q ? { OR: [{ name: { contains: q, mode: "insensitive" } }, { code: { contains: q, mode: "insensitive" } }] } : {}),
  };
  const [drives, total] = await Promise.all([
    prisma.drive.findMany({
      where,
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        assessment: { select: { title: true, status: true, durationMinutes: true } },
        roles: { select: { title: true, assessment: { select: { status: true } } } },
        _count: { select: { candidates: true } },
      },
    }),
    prisma.drive.count({ where }),
  ]);

  return (
    <>
      <PageHeader
        title="Test links"
        description="Copy a drive's link and send it to candidates (WhatsApp, email or the college placement cell). Each link opens that drive's registration page."
      />
      <div className="mb-4">
        <SearchBar placeholder="Search drive name or code" value={q} />
      </div>
      <Card>
        {drives.length === 0 ? (
          <EmptyState title={q ? `No drive matches “${q}”` : "No drives yet"} description={q ? undefined : "An Assessment Admin needs to create a drive first."} />
        ) : (
          <Table className="min-w-[900px]">
            <THead>
              <tr>
                <TH className="w-[28%]">Drive</TH>
                <TH>Status</TH>
                <TH>Test / roles</TH>
                <TH>Closes on</TH>
                <TH className="text-right">Registered</TH>
                <TH>Candidate link</TH>
              </tr>
            </THead>
            <TBody>
              {drives.map((d) => {
                const live = driveLive(d);
                return (
                  <TR key={d.id}>
                    <TD>
                      <p className="font-medium text-slate-900">{d.name}</p>
                      <p className="font-mono text-xs text-slate-500">/drive/{d.code}</p>
                    </TD>
                    <TD>
                      {live ? (
                        <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                          <span className="h-2 w-2 rounded-full bg-emerald-500" /> Live
                        </span>
                      ) : (
                        <StatusBadge status={d.status} label={d.status === "OPEN" ? "Not ready" : undefined} />
                      )}
                    </TD>
                    <TD className="text-sm">
                      {d.roles.length
                        ? d.roles.map((r) => r.title).join(", ")
                        : d.assessment
                          ? `${d.assessment.title} · ${d.assessment.durationMinutes} min`
                          : <span className="text-slate-400">No assessment</span>}
                    </TD>
                    <TD className="whitespace-nowrap text-xs">{d.endsAt ? formatDateTime(d.endsAt) : "—"}</TD>
                    <TD className="text-right tabular-nums">
                      {can(user.role, "candidates.view") ? (
                        <Link href={`/console/candidates?drive=${d.id}`} className="font-medium text-brand-700 hover:underline">{d._count.candidates}</Link>
                      ) : (
                        d._count.candidates
                      )}
                    </TD>
                    <TD>
                      <div className="flex items-center gap-2">
                        <CopyLink path={`/drive/${d.code}`} compact />
                        <a href={`/drive/${d.code}`} target="_blank" rel="noreferrer" className="whitespace-nowrap text-xs font-medium text-slate-600 hover:text-brand-700">
                          Open ↗
                        </a>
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
