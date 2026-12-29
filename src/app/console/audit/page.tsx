import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/form";
import { Pagination, pageOf } from "@/components/pagination";
import { cn, formatDateTime } from "@/lib/utils";
import { can, ROLE_LABELS } from "@/lib/permissions";
import { SelectAll } from "@/components/select-all";
import { ConfirmButton } from "@/components/confirm-button";
import { ACTOR_OPTIONS, auditWhere, hasFilter } from "@/lib/audit-filter";
import { deleteAuditMatching, deleteAuditRows, purgeAuditOlderThan } from "./actions";
import { AutoSubmit } from "@/components/auto-submit";

export const metadata = { title: "Audit log" };
const PAGE_SIZE = 10;
const th = "border-r border-slate-200 px-3 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 last:border-r-0";
const td = "border-r border-slate-200 px-3 py-3 align-top last:border-r-0";

/** "candidate.registered" → "Candidate · registered" */
function actionLabel(a: string) {
  const [area, ...rest] = a.split(".");
  return { area: area.replace(/_/g, " "), what: rest.join(" ").replace(/_/g, " ") || area };
}

/** Metadata as short key: value pairs instead of raw JSON. */
function details(meta: unknown): [string, string][] {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return meta == null ? [] : [["value", JSON.stringify(meta)]];
  return Object.entries(meta as Record<string, unknown>)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .slice(0, 8)
    .map(([k, v]) => [k.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase(), typeof v === "object" ? JSON.stringify(v) : String(v)]);
}

export default async function AuditPage({ searchParams }: { searchParams: Promise<{ action?: string; actor?: string; target?: string; page?: string }> }) {
  const user = await requireStaff("audit.view");
  const canManage = can(user.role, "audit.manage");
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const filter = { action: sp.action, actor: sp.actor, target: sp.target };
  const filtered = hasFilter(filter);
  const where = await auditWhere(filter);
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.auditLog.count({ where }),
  ]);
  const staffIds = [...new Set(rows.filter((r) => r.actorType === "STAFF" && r.actorId).map((r) => r.actorId!))];
  const staff = new Map((await prisma.user.findMany({ where: { id: { in: staffIds } }, select: { id: true, name: true, role: true } })).map((u) => [u.id, u]));
  const candIds = [...new Set(rows.filter((r) => r.actorType === "CANDIDATE" && r.actorId).map((r) => r.actorId!))];
  const cands = new Map((await prisma.candidate.findMany({ where: { id: { in: candIds } }, select: { id: true, fullName: true } })).map((c) => [c.id, c.fullName]));
  const control = "h-10";

  return (
    <>
      <PageHeader title="Audit log" description="Who did what and when: settings, logins, scores, HR decisions, exports, test papers and student activity." />

      <Card className="overflow-visible">
        {/* Filters */}
        <form method="get" className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto_auto]" key={JSON.stringify(sp)}>
          <AutoSubmit />
          <Input name="action" placeholder="Action, e.g. candidate. or score." defaultValue={sp.action} aria-label="Action" className={control} />
          <Select name="actor" defaultValue={sp.actor ?? ""} aria-label="Done by" className={control}>
            <option value="">Anyone</option>
            {ACTOR_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
          <Input name="target" placeholder="Target ID" defaultValue={sp.target} aria-label="Target" className={control} />
          <button type="submit" className="h-10 rounded-lg bg-ink px-5 text-sm font-semibold text-brand-300 hover:bg-[#1f1d1a]">Apply</button>
          {filtered ? (
            <Link href="/console/audit" className="inline-flex h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Clear</Link>
          ) : (
            <span className="hidden lg:block" />
          )}
        </form>

        {/* Clean-up */}
        {canManage && (
          <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
            <form action={purgeAuditOlderThan} className="flex flex-wrap items-center gap-2 text-sm text-slate-700">
              <span>Delete entries older than</span>
              <Input name="days" type="number" min={0} max={3650} defaultValue={90} className="h-9 w-20" aria-label="Days" />
              <span>days</span>
              <ConfirmButton message="Delete all audit entries older than the given number of days?" className="inline-flex h-9 items-center rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-700 hover:bg-red-50">
                Delete old entries
              </ConfirmButton>
            </form>
            <div className="flex flex-wrap items-center gap-2">
              <form action={deleteAuditRows} id="audit-rows" className="contents">
                <ConfirmButton message="Delete the ticked audit entries?" className="inline-flex h-9 items-center rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-700 hover:bg-red-50">
                  Delete ticked
                </ConfirmButton>
              </form>
              <form action={deleteAuditMatching} className="contents">
                <input type="hidden" name="f_action" value={sp.action ?? ""} />
                <input type="hidden" name="f_actor" value={sp.actor ?? ""} />
                <input type="hidden" name="f_target" value={sp.target ?? ""} />
                <ConfirmButton
                  message={filtered ? `Delete all ${total} entries matching the filter?` : `This deletes ALL ${total} audit entries and leaves the log empty. Continue?`}
                  className="inline-flex h-9 items-center rounded-lg bg-red-600 px-3 text-sm font-medium text-white hover:bg-red-700"
                >
                  {filtered ? `Delete ${total.toLocaleString("en-IN")} matching` : `Clear entire log (${total.toLocaleString("en-IN")})`}
                </ConfirmButton>
              </form>
            </div>
          </div>
        )}

        <div className="max-h-[65vh] overflow-auto overscroll-contain">
          <table className="w-full min-w-[960px] table-fixed border-collapse text-sm">
            <colgroup>
              {canManage && <col className="w-11" />}
              <col className="w-14" />
              <col className="w-40" />
              <col className="w-52" />
              <col className="w-56" />
              <col className="w-36" />
              <col />
            </colgroup>
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-[#f8f1e3]">
              <tr>
                {canManage && (
                  <th className={cn(th, "text-center")}>
                    <SelectAll form="audit-rows" />
                  </th>
                )}
                <th className={cn(th, "text-center")}>S.No</th>
                <th className={th}>Time</th>
                <th className={th}>Done by</th>
                <th className={th}>Action</th>
                <th className={th}>Target</th>
                <th className={th}>Details</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={canManage ? 7 : 6} className="px-4 py-12 text-center text-sm text-slate-500">
                    {filtered ? "No entries match this filter." : "The audit log is empty. New activity will show up here."}
                  </td>
                </tr>
              )}
              {rows.map((r, i) => {
                const s = r.actorType === "STAFF" ? staff.get(r.actorId ?? "") : null;
                const a = actionLabel(r.action);
                const d = details(r.metadata);
                return (
                  <tr key={r.id} className="border-b border-slate-200 last:border-b-0 hover:bg-slate-50/60">
                    {canManage && (
                      <td className={cn(td, "text-center")}>
                        <input type="checkbox" name="ids" value={r.id} form="audit-rows" aria-label="Select entry" className="h-4 w-4 accent-brand-600" />
                      </td>
                    )}
                    <td className={cn(td, "text-center tabular-nums text-slate-500")}>{(page - 1) * PAGE_SIZE + i + 1}</td>
                    <td className={cn(td, "text-xs text-slate-700")}>{formatDateTime(r.createdAt)}</td>
                    <td className={td}>
                      {r.actorType === "STAFF" ? (
                        <>
                          <p className="truncate font-medium text-slate-900">{s?.name ?? "Deleted user"}</p>
                          <Badge tone="brand">{s ? ROLE_LABELS[s.role] : "Staff"}</Badge>
                        </>
                      ) : r.actorType === "CANDIDATE" ? (
                        <>
                          <p className="truncate font-medium text-slate-900">{cands.get(r.actorId ?? "") ?? "Student"}</p>
                          <Badge tone="violet">Student</Badge>
                        </>
                      ) : (
                        <>
                          <p className="font-medium text-slate-900">System</p>
                          <Badge tone="slate">Automatic</Badge>
                        </>
                      )}
                    </td>
                    <td className={td}>
                      <p className="font-medium capitalize text-slate-900">{a.what}</p>
                      <p className="font-mono text-[11px] text-slate-500">{r.action}</p>
                    </td>
                    <td className={cn(td, "text-xs")}>
                      {r.targetType ? (
                        <>
                          <p className="text-slate-700">{r.targetType}</p>
                          <Link href={`/console/audit?target=${encodeURIComponent(r.targetId ?? "")}`} className="font-mono text-[11px] text-brand-700 hover:underline" title="All entries for this target">
                            …{r.targetId?.slice(-8)}
                          </Link>
                        </>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className={td}>
                      {d.length > 0 ? (
                        <dl className="flex flex-wrap gap-1.5">
                          {d.map(([k, v]) => (
                            <div key={k} className="inline-flex max-w-full items-center gap-1 rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px]">
                              <dt className="text-slate-500">{k}</dt>
                              <dd className="truncate font-medium text-slate-800" title={v}>{v.length > 60 ? `${v.slice(0, 60)}…` : v}</dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                      {r.ip && <p className="mt-1 text-[11px] text-slate-400">IP {r.ip}</p>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ action: sp.action || undefined, actor: sp.actor || undefined, target: sp.target || undefined }} alwaysShowControls />
      </Card>
    </>
  );
}
