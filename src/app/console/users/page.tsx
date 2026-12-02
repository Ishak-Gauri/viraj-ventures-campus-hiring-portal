import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/permissions";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Select } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/submit-button";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination, pageOf } from "@/components/pagination";
import { SearchBar } from "@/components/search-bar";
import { formatDateTime } from "@/lib/utils";
import { deleteUser, resetPassword, updateUser } from "./actions";
import { ConfirmButton } from "@/components/confirm-button";
import { CreateUserForm } from "./create-user-form";
import { ResetPasswordButton } from "./reset-password-button";

export const metadata = { title: "Users & roles" };
const PAGE_SIZE = 20;

const ROLE_HELP: Record<string, string> = {
  SYSTEM_ADMIN: "Full access incl. users, settings, audit",
  ASSESSMENT_ADMIN: "Drives, assessments, questions, AI generator",
  HR: "Dashboard, test links, candidates, decisions, reports, Excel/PDF",
  EVALUATOR: "Review queue only (anonymous answers)",
};

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ page?: string; q?: string }> }) {
  const me = await requireStaff("users.manage");
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const q = (sp.q ?? "").trim();
  const where = q
    ? { OR: [{ name: { contains: q, mode: "insensitive" as const } }, { email: { contains: q, mode: "insensitive" as const } }] }
    : {};
  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    prisma.user.findMany({
      where,
      orderBy: [{ active: "desc" }, { role: "asc" }, { name: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  return (
    <>
      <PageHeader title="Users & roles" description="Create staff accounts and give each person only the access they need." />

      {/* Add user + role guide side by side on wide screens, stacked on small */}
      <div className="mb-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Add user" description="A temporary password is generated and shown once. Share it securely." />
          <CardBody>
            <CreateUserForm />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="What each role can do" />
          <Table className="min-w-[420px]">
            <THead>
              <tr>
                <TH className="w-44">Role</TH>
                <TH>Access</TH>
              </tr>
            </THead>
            <TBody>
              {Object.entries(ROLE_HELP).map(([k, v]) => (
                <TR key={k}>
                  <TD className="whitespace-nowrap">
                    <StatusBadge status={k} label={ROLE_LABELS[k as keyof typeof ROLE_LABELS]} />
                  </TD>
                  <TD>{v}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        </Card>
      </div>

      <Card>
        <CardHeader title={`Staff accounts (${total})`} />
        <div className="border-b border-slate-200 px-5 py-3">
          <SearchBar placeholder="Search name or email" value={q} />
        </div>
        <Table className="min-w-[1080px] table-fixed">
          <colgroup>
            <col className="w-[30%]" />
            <col className="w-[22%]" />
            <col className="w-[10%]" />
            <col className="w-[14%]" />
            <col className="w-[24%]" />
          </colgroup>
          <THead>
            <tr>
              <TH>User</TH>
              <TH>Role</TH>
              <TH>Status</TH>
              <TH>Last sign-in</TH>
              <TH>Actions</TH>
            </tr>
          </THead>
          <TBody>
            {users.map((u) => {
              const isMe = u.id === me.id;
              const formId = `user-${u.id}`;
              return (
                <TR key={u.id}>
                  <TD>
                    <div className="flex items-start gap-3">
                      <span className="bg-gold-gradient grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-bold text-ink">
                        {u.name.charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="flex flex-wrap items-center gap-2 font-medium text-slate-900">
                          {u.name}
                          {isMe && <Badge tone="slate">You</Badge>}
                        </p>
                        <p className="break-all text-sm text-slate-500">{u.email}</p>
                      </div>
                    </div>
                  </TD>
                  <TD>
                    {isMe ? (
                      <StatusBadge status={u.role} label={ROLE_LABELS[u.role]} />
                    ) : (
                      <Select form={formId} name="role" defaultValue={u.role} className="h-9 w-full text-sm" aria-label={`Role for ${u.name}`}>
                        {Object.entries(ROLE_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>{v}</option>
                        ))}
                      </Select>
                    )}
                    <p className="mt-1 text-xs text-slate-500">{ROLE_HELP[u.role]}</p>
                  </TD>
                  <TD>
                    {isMe ? (
                      <StatusBadge status="APPROVED" label="Active" />
                    ) : (
                      <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                        <input form={formId} type="checkbox" name="active" defaultChecked={u.active} className="h-4 w-4 accent-brand-600" />
                        {u.active ? "Active" : <span className="font-medium text-red-600">Disabled</span>}
                      </label>
                    )}
                  </TD>
                  <TD className="text-sm">{formatDateTime(u.lastLoginAt)}</TD>
                  <TD>
                    {isMe ? (
                      <span className="text-xs text-slate-400">Change your password under “My account”.</span>
                    ) : (
                      <div className="flex flex-wrap items-start gap-2">
                        <form id={formId} action={updateUser.bind(null, u.id)}>
                          <SubmitButton size="sm" variant="outline" className="h-9">Save</SubmitButton>
                        </form>
                        <ResetPasswordButton action={resetPassword.bind(null, u.id)} name={u.name} />
                        <form action={deleteUser.bind(null, u.id)}>
                          <ConfirmButton
                            message={`Delete ${u.name}? If this user has decisions, reviews or questions on record they will be deactivated instead.`}
                            className="inline-flex h-9 items-center rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-700 hover:bg-red-50"
                          >
                            Delete
                          </ConfirmButton>
                        </form>
                      </div>
                    )}
                  </TD>
                </TR>
              );
            })}
          </TBody>
        </Table>
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ q: q || undefined }} />
      </Card>
    </>
  );
}
