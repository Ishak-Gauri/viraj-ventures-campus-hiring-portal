import type { ActorType, Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { TBody, TD, TH, TR } from "@/components/ui/table";
import { Pagination, pageOf } from "@/components/pagination";
import { formatDateTime } from "@/lib/utils";
import { can } from "@/lib/permissions";
import { SelectAll } from "@/components/select-all";
import { ConfirmButton } from "@/components/confirm-button";
import { deleteAuditMatching, deleteAuditRows, purgeAuditOlderThan } from "./actions";

export const metadata = { title: "Audit log" };
const PAGE_SIZE = 12;

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string; actor?: string; target?: string; page?: string }> }) {
  const user = await requireStaff("audit.view");
  const canManage = can(user.role, "audit.manage");
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const where: Prisma.AuditLogWhereInput = {
    ...(sp.action ? { action: { startsWith: sp.action } } : {}),
    ...(sp.actor && ["STAFF", "CANDIDATE", "SYSTEM"].includes(sp.actor) ? { actorType: sp.actor as ActorType } : {}),
    ...(sp.target ? { targetId: sp.target } : {}),
  };
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.auditLog.count({ where }),
  ]);
  const staffIds = [...new Set(rows.filter((r) => r.actorType === "STAFF" && r.actorId).map((r) => r.actorId!))];
  const staff = new Map((await prisma.user.findMany({ where: { id: { in: staffIds } }, select: { id: true, name: true } })).map((u) => [u.id, u.name]));

  return (
    <>
      <PageHeader title="Audit log" description="Configuration changes, logins, score overrides, decisions, exports and assessment events." />
      <Card className="mb-4 p-4">
        <form method="get" className="grid gap-3 sm:grid-cols-4">
          <Input name="action" placeholder="Action prefix, e.g. score." defaultValue={sp.action} aria-label="Action" />
          <Select name="actor" defaultValue={sp.actor ?? ""} aria-label="Actor type">
            <option value="">Any actor</option>
            <option value="STAFF">Staff</option>
            <option value="CANDIDATE">Candidate</option>
            <option value="SYSTEM">System</option>
          </Select>
          <Input name="target" placeholder="Target ID" defaultValue={sp.target} aria-label="Target" />
          <Button type="submit" variant="secondary">Filter</Button>
        </form>
      </Card>
      {canManage && (
        <Card className="mb-4 p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <form action={purgeAuditOlderThan} className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
              <span>Delete entries older than</span>
              <Input name="days" type="number" min={0} max={3650} defaultValue={90} className="h-9 w-24" aria-label="Days" />
              <span>days</span>
              <ConfirmButton message="Delete all audit entries older than the given number of days?" className="inline-flex h-9 items-center rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-700 hover:bg-red-50">
                Purge old entries
              </ConfirmButton>
            </form>
            <form action={deleteAuditMatching} className="flex flex-wrap items-center gap-2">
              <input type="hidden" name="f_action" value={sp.action ?? ""} />
              <input type="hidden" name="f_actor" value={sp.actor ?? ""} />
              <input type="hidden" name="f_target" value={sp.target ?? ""} />
              <ConfirmButton
                message={sp.action || sp.actor || sp.target ? `Delete all ${total} entries matching the current filter?` : `No filter is applied — this deletes ALL ${total} audit entries. Continue?`}
                className="inline-flex h-9 items-center rounded-lg bg-red-600 px-3 text-sm font-medium text-white hover:bg-red-700"
              >
                {sp.action || sp.actor || sp.target ? `Delete all ${total} matching` : `Clear entire log (${total})`}
              </ConfirmButton>
            </form>
          </div>
          <p className="mt-2 text-xs text-slate-500">Every purge is itself recorded as an <code>audit.purged</code> entry.</p>
        </Card>
      )}
      <Card>
        <form action={deleteAuditRows}>
        {canManage && (
          <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <span className="text-sm text-slate-600">Tick rows to delete them individually.</span>
            <ConfirmButton message="Delete the selected audit entries?" className="inline-flex h-8 items-center rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50">
              Delete selected
            </ConfirmButton>
          </div>
        )}
        <div className="max-h-[65vh] overflow-auto overscroll-contain">
        <table className="w-full min-w-[900px] border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 border-b-2 border-slate-300 bg-slate-100 text-xs uppercase tracking-wide text-slate-600">
            <tr>
              {canManage && <TH className="w-10 text-center"><SelectAll /></TH>}
              <TH>Time</TH>
              <TH>Actor</TH>
              <TH>Action</TH>
              <TH>Target</TH>
              <TH>Details</TH>
            </tr>
          </thead>
          <TBody>
            {rows.length === 0 && (
              <TR>
                <TD colSpan={canManage ? 6 : 5} className="py-8 text-center text-slate-500">No audit entries match.</TD>
              </TR>
            )}
            {rows.map((r) => (
              <TR key={r.id}>
                {canManage && (
                  <TD className="text-center">
                    <input type="checkbox" name="ids" value={r.id} aria-label="Select entry" className="h-4 w-4 accent-brand-600" />
                  </TD>
                )}
                <TD className="whitespace-nowrap text-xs">{formatDateTime(r.createdAt)}</TD>
                <TD className="text-xs">
                  <Badge tone={r.actorType === "STAFF" ? "brand" : r.actorType === "SYSTEM" ? "slate" : "violet"}>{r.actorType}</Badge>
                  <p className="mt-0.5">{r.actorType === "STAFF" ? staff.get(r.actorId ?? "") ?? r.actorId : r.actorId?.slice(-8)}</p>
                </TD>
                <TD className="font-mono text-xs">{r.action}</TD>
                <TD className="text-xs">{r.targetType ? `${r.targetType} ${r.targetId?.slice(-8)}` : "—"}</TD>
                <TD className="max-w-sm">
                  {r.metadata ? <code className="break-words break-all text-[11px] text-slate-500">{JSON.stringify(r.metadata)}</code> : null}
                  {r.ip && <p className="text-[11px] text-slate-400">IP {r.ip}</p>}
                </TD>
              </TR>
            ))}
          </TBody>
        </table>
        </div>
        </form>
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ ...sp, page: undefined }} />
      </Card>
    </>
  );
}
