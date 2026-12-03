import Link from "next/link";
import { Archive, CopyPlus, Eye, Lock, PenLine, Plus, Rocket, Send, Trash2, Undo2, Unlock } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { LinkButton } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Select } from "@/components/ui/form";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination, pageOf } from "@/components/pagination";
import { SearchBar } from "@/components/search-bar";
import { ActionMenu } from "@/components/action-menu";
import { MenuDivider, menuDanger, menuItem } from "@/components/menu-styles";
import { ConfirmButton } from "@/components/confirm-button";
import { formatDateTime } from "@/lib/utils";
import { deleteAssessment, newVersion, setAssessmentRole, setAssessmentStatus, setAssessmentDuration } from "./actions";

export const metadata = { title: "Assessments" };
const PAGE_SIZE = 8;

export default async function AssessmentsPage({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  await requireStaff("assessments.manage");
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const q = (sp.q ?? "").trim();
  const where = q
    ? { OR: [{ title: { contains: q, mode: "insensitive" as const } }, { jobRole: { is: { name: { contains: q, mode: "insensitive" as const } } } }] }
    : {};
  const [total, rows, roles] = await Promise.all([
    prisma.assessment.count({ where }),
    prisma.assessment.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: { jobRole: { select: { id: true, name: true } }, _count: { select: { sections: true, attempts: true, drives: true, roles: true } } },
    }),
    prisma.jobRole.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
  ]);

  return (
    <>
      <PageHeader
        title="Test papers"
        description="A test paper is what a candidate actually takes: its time, pass mark, sections and how many questions each student gets. It picks questions only from its job role's question bank."
        actions={
          <LinkButton href="/console/assessments/new">
            <Plus className="h-4 w-4" /> New test paper
          </LinkButton>
        }
      />
      <div className="mb-4">
        <SearchBar placeholder="Search assessment title or job role" value={q} />
      </div>
      <Card className="overflow-visible">
        {rows.length === 0 ? (
          <EmptyState title="No assessments yet" action={<LinkButton href="/console/assessments/new">Create assessment</LinkButton>} />
        ) : (
          <Table className="min-w-[900px]">
            <THead>
              <tr>
                <TH>Test</TH>
                <TH>Status</TH>
                <TH>Test time</TH>
                <TH>Used in</TH>
                <TH>Updated</TH>
                <TH className="text-right">Actions</TH>
              </tr>
            </THead>
            <TBody>
              {rows.map((a) => {
                const editable = a.status === "DRAFT" || a.status === "REVIEW";
                const deletable = !a._count.attempts && !a._count.drives && !a._count.roles;
                const live = a.status === "PUBLISHED" || a.status === "ACTIVE";
                return (
                  <TR key={a.id}>
                    <TD>
                      <Link href={`/console/assessments/${a.id}`} className="font-semibold text-slate-900 hover:text-brand-700">{a.title}</Link>
                      <p className="text-xs text-slate-500">Version {a.version}</p>
                      <div className="mt-1.5">
                        {editable ? (
                          <form action={setAssessmentRole.bind(null, a.id)} className="flex items-center gap-1.5">
                            <Select name="jobRoleId" defaultValue={a.jobRoleId ?? ""} className={a.jobRoleId ? "h-8 max-w-[200px] text-xs" : "h-8 max-w-[200px] border-red-300 text-xs"} aria-label="Job role">
                              <option value="" disabled>Choose job role…</option>
                              {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                            </Select>
                            <button type="submit" className="h-8 rounded-md bg-ink px-2 text-xs font-medium text-brand-300">Save</button>
                          </form>
                        ) : a.jobRole ? (
                          <Link href={`/console/banks/${a.jobRole.id}`} className="inline-flex rounded-md bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-800 ring-1 ring-brand-200 hover:underline">
                            {a.jobRole.name}
                          </Link>
                        ) : (
                          <span className="text-xs font-medium text-red-600">No job role (make a new version to set one)</span>
                        )}
                      </div>
                    </TD>
                    <TD>
                      <div className="flex flex-col items-start gap-1.5">
                        <StatusBadge status={a.status} />
                        {live && (
                          <form action={setAssessmentStatus.bind(null, a.id, "CLOSED")}>
                            <button className="h-7 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50">Make inactive</button>
                          </form>
                        )}
                        {a.status === "CLOSED" && (
                          <form action={setAssessmentStatus.bind(null, a.id, "PUBLISHED")}>
                            <button className="h-7 whitespace-nowrap rounded-md border border-emerald-200 bg-white px-2 text-[11px] font-medium text-emerald-700 hover:bg-emerald-50">Make active</button>
                          </form>
                        )}
                      </div>
                    </TD>
                    <TD className="whitespace-nowrap">
                      {a.status !== "ARCHIVED" ? (
                        <form action={setAssessmentDuration.bind(null, a.id)} className="inline-flex items-center gap-1">
                          <input
                            name="durationMinutes"
                            type="number"
                            min={1}
                            max={600}
                            defaultValue={a.durationMinutes}
                            aria-label="Test time in minutes"
                            className="h-8 w-16 rounded-md border border-slate-300 px-2 text-right text-sm tabular-nums"
                          />
                          <span className="text-xs text-slate-500">min</span>
                          <button type="submit" className="h-8 rounded-md bg-ink px-2 text-xs font-medium text-brand-300">Save</button>
                        </form>
                      ) : (
                        <span className="tabular-nums">{a.durationMinutes} min</span>
                      )}
                    </TD>
                    <TD className="text-xs leading-5 text-slate-600">
                      <p><b className="tabular-nums text-slate-900">{a._count.sections}</b> section(s)</p>
                      <p><b className="tabular-nums text-slate-900">{a._count.drives + a._count.roles}</b> drive / role link(s)</p>
                      <p><b className="tabular-nums text-slate-900">{a._count.attempts}</b> candidate attempt(s)</p>
                    </TD>
                    <TD className="whitespace-nowrap text-xs">{formatDateTime(a.updatedAt)}</TD>
                    <TD className="text-right">
                      <ActionMenu>
                        <Link href={`/console/assessments/${a.id}`} className={menuItem}><PenLine className="h-4 w-4" /> Open / edit</Link>
                        <Link href={`/console/assessments/${a.id}/preview`} className={menuItem}><Eye className="h-4 w-4" /> Preview</Link>
                        <MenuDivider />
                        {a.status === "DRAFT" && (
                          <form action={setAssessmentStatus.bind(null, a.id, "REVIEW")}><button className={menuItem}><Send className="h-4 w-4" /> Submit for review</button></form>
                        )}
                        {a.status === "REVIEW" && (
                          <form action={setAssessmentStatus.bind(null, a.id, "DRAFT")}><button className={menuItem}><Undo2 className="h-4 w-4" /> Back to draft</button></form>
                        )}
                        {editable && (
                          <Link href={`/console/assessments/${a.id}`} className={menuItem}><Rocket className="h-4 w-4" /> Publish (checks first)</Link>
                        )}
                        {(a.status === "PUBLISHED" || a.status === "ACTIVE") && (
                          <form action={setAssessmentStatus.bind(null, a.id, "CLOSED")}><button className={menuItem}><Lock className="h-4 w-4" /> Close</button></form>
                        )}
                        {a.status === "CLOSED" && (
                          <form action={setAssessmentStatus.bind(null, a.id, "PUBLISHED")}><button className={menuItem}><Unlock className="h-4 w-4" /> Re-open</button></form>
                        )}
                        {a.status !== "ARCHIVED" && a.status !== "ACTIVE" && (
                          <form action={setAssessmentStatus.bind(null, a.id, "ARCHIVED")}><button className={menuItem}><Archive className="h-4 w-4" /> Archive</button></form>
                        )}
                        {a.status === "ARCHIVED" && (
                          <form action={setAssessmentStatus.bind(null, a.id, "CLOSED")}><button className={menuItem}><Undo2 className="h-4 w-4" /> Restore (closed)</button></form>
                        )}
                        <form action={newVersion.bind(null, a.id)}><button className={menuItem}><CopyPlus className="h-4 w-4" /> Duplicate as new version</button></form>
                        <MenuDivider />
                        <form action={deleteAssessment.bind(null, a.id)}>
                          <ConfirmButton
                            message={`Delete "${a.title}"? Sections are removed; questions stay in their role bank.`}
                            className={menuDanger}
                            disabled={!deletable}
                          >
                            <Trash2 className="h-4 w-4" /> {deletable ? "Delete" : "Delete (in use — archive instead)"}
                          </ConfirmButton>
                        </form>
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
