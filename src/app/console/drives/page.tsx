import Link from "next/link";
import { Plus } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { ShareLink } from "@/components/share-link";
import { formatDateTime } from "@/lib/utils";
import { ActionMenu } from "@/components/action-menu";
import { MenuDivider, menuDanger, menuItem } from "@/components/menu-styles";
import { ConfirmButton } from "@/components/confirm-button";
import { Archive, Copy, ExternalLink, FileSearch, Lock, PenLine, Play, Trash2 } from "lucide-react";
import { deleteDrive, deleteDriveWithCandidates, duplicateDrive, setDriveStatus } from "./actions";
import { can } from "@/lib/permissions";
import { Pagination, pageOf } from "@/components/pagination";
import { SearchBar } from "@/components/search-bar";

export const metadata = { title: "Recruitment drives" };

const PAGE_SIZE = 8;

export default async function DrivesPage({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  const user = await requireStaff("drives.manage");
  const canDeleteAll = can(user.role, "candidates.delete");
  const now = new Date();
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
    include: {
      assessment: { select: { title: true, version: true, status: true } },
      roles: { orderBy: { order: "asc" }, select: { title: true, assessment: { select: { status: true } } } },
      _count: { select: { candidates: true } },
    },
  });

  return (
    <>
      <PageHeader
        title="Recruitment drives"
        description="Each drive has its own candidate link. Share it with the college placement cell."
        actions={
          <LinkButton href="/console/drives/new">
            <Plus className="h-4 w-4" /> New drive
          </LinkButton>
        }
      />
      <div className="mb-4"><SearchBar placeholder="Search drive name or code" value={q} /></div>
      <Card>
        {drives.length === 0 ? (
          <EmptyState title="No drives yet" description="Create your first recruitment drive." action={<LinkButton href="/console/drives/new">New drive</LinkButton>} />
        ) : (
          <Table className="min-w-[860px]">
            <THead>
              <tr>
                <TH>Drive</TH>
                <TH>Status</TH>
                <TH>Candidate link</TH>
                <TH>Test / job roles</TH>
                <TH>Registration dates</TH>
                <TH className="text-right">Candidates</TH>
                <TH className="text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {drives.map((d) => {
                const isLive = (s?: string) => !!s && ["PUBLISHED", "ACTIVE"].includes(s);
                const hasTest = isLive(d.assessment?.status) || d.roles.some((r) => isLive(r.assessment.status));
                const ended = !!d.endsAt && d.endsAt <= now;
                const live = d.status === "OPEN" && hasTest && !ended;
                // Why an "Open" drive is not on the candidate homepage
                const hidden =
                  d.status !== "OPEN"
                    ? null
                    : ended
                      ? { label: "Registration ended", hint: "Hidden from candidates. Edit the drive and move the end date to reopen it." }
                      : !hasTest
                        ? { label: "No published test", hint: "Hidden from candidates. Publish the test of at least one job role." }
                        : null;
                return (
                  <TR key={d.id}>
                    <TD>
                      <Link href={`/console/drives/${d.id}`} className="font-medium text-slate-900 hover:text-brand-700">
                        {d.name}
                      </Link>
                      <p className="font-mono text-xs text-slate-500">/drive/{d.code}</p>
                    </TD>
                    <TD>
                      {hidden ? (
                        <>
                          <Badge tone="amber">{hidden.label}</Badge>
                          <p className="mt-1 max-w-[180px] text-[11px] leading-snug text-amber-800">{hidden.hint}</p>
                          {ended && (
                            <Link href={`/console/drives/${d.id}#endsAt`} className="mt-1 inline-block text-[11px] font-semibold text-brand-700 hover:underline">
                              Extend end date →
                            </Link>
                          )}
                        </>
                      ) : (
                        <StatusBadge status={d.status} />
                      )}
                    </TD>
                    <TD>
                      <ShareLink path={`/drive/${d.code}`} title={d.name} live={live} />
                      {!live && <p className="mt-1 text-[11px] text-amber-700">{ended ? "Not accepting candidates (ended)" : "Not accepting candidates yet"}</p>}
                    </TD>
                    <TD className="text-sm">
                      {d.roles.length > 0 ? (
                        <>
                          <p className="font-medium text-slate-800">{d.roles.length} job role(s)</p>
                          <p className="text-xs text-slate-500">{d.roles.map((r) => r.title).join(", ")}</p>
                        </>
                      ) : d.assessment ? (
                        `${d.assessment.title} (v${d.assessment.version})`
                      ) : (
                        <span className="text-slate-400">Not set</span>
                      )}
                    </TD>
                    <TD className="text-xs">
                      {!d.startsAt && !d.endsAt ? (
                        <span className="text-slate-500">Anytime (no dates set)</span>
                      ) : (
                        <>
                          <p><span className="text-slate-400">Starts:</span> {d.startsAt ? formatDateTime(d.startsAt) : "now"}</p>
                          <p className={ended ? "font-semibold text-red-700" : undefined}>
                            <span className={ended ? "text-red-500" : "text-slate-400"}>{ended ? "Ended:" : "Ends:"}</span> {d.endsAt ? formatDateTime(d.endsAt) : "no end date"}
                          </p>
                        </>
                      )}
                    </TD>
                    <TD className="text-right tabular-nums">
                      <Link href={`/console/candidates?drive=${d.id}`} className="hover:text-brand-700">
                        {d._count.candidates}
                      </Link>
                    </TD>
                    <TD className="text-right">
                      <ActionMenu>
                        <Link href={`/console/drives/${d.id}`} className={menuItem}><PenLine className="h-4 w-4" /> Open / edit</Link>
                        <a href={`/drive/${d.code}`} target="_blank" rel="noreferrer" className={menuItem}><ExternalLink className="h-4 w-4" /> Open public page</a>
                        <Link href={`/console/reports/${d.id}`} className={menuItem}><FileSearch className="h-4 w-4" /> Drive report</Link>
                        <MenuDivider />
                        {d.status !== "OPEN" && d.status !== "ARCHIVED" && (
                          <form action={setDriveStatus.bind(null, d.id, "OPEN")}><button className={menuItem}><Play className="h-4 w-4" /> Open for registration</button></form>
                        )}
                        {d.status === "OPEN" && d.endsAt && d.endsAt <= now && (
                          <Link href={`/console/drives/${d.id}?notice=${encodeURIComponent("Registration has ended. Please extend the end date (Registration ends) and save to reopen the drive.")}#endsAt`} className={menuItem}>
                            <Play className="h-4 w-4" /> Reopen (extend end date)
                          </Link>
                        )}
                        {d.status === "OPEN" && (
                          <form action={setDriveStatus.bind(null, d.id, "CLOSED")}><button className={menuItem}><Lock className="h-4 w-4" /> Close registration</button></form>
                        )}
                        {d.status !== "ARCHIVED" ? (
                          <form action={setDriveStatus.bind(null, d.id, "ARCHIVED")}><button className={menuItem}><Archive className="h-4 w-4" /> Archive</button></form>
                        ) : (
                          <form action={setDriveStatus.bind(null, d.id, "CLOSED")}><button className={menuItem}><Archive className="h-4 w-4" /> Restore (closed)</button></form>
                        )}
                        <form action={duplicateDrive.bind(null, d.id)}><button className={menuItem}><Copy className="h-4 w-4" /> Duplicate</button></form>
                        <MenuDivider />
                        {d._count.candidates === 0 ? (
                          <form action={deleteDrive.bind(null, d.id)}>
                            <ConfirmButton message={`Delete drive "${d.name}"?`} className={menuDanger}>
                              <Trash2 className="h-4 w-4" /> Delete drive
                            </ConfirmButton>
                          </form>
                        ) : canDeleteAll ? (
                          <form action={deleteDriveWithCandidates.bind(null, d.id)}>
                            <ConfirmButton
                              message={`Delete drive "${d.name}" AND its ${d._count.candidates} candidate(s) with all their test answers? This cannot be undone.`}
                              className={menuDanger}
                            >
                              <Trash2 className="h-4 w-4" /> Delete drive + {d._count.candidates} candidate(s)
                            </ConfirmButton>
                          </form>
                        ) : (
                          <span className="block px-3 py-2 text-xs text-slate-400">Has candidates — archive instead</span>
                        )}
                      </ActionMenu>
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
