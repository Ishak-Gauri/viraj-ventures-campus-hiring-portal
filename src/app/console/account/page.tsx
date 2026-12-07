import { requireStaff } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { can, ROLE_LABELS } from "@/lib/permissions";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { ConfirmButton } from "@/components/confirm-button";
import { formatDateTime } from "@/lib/utils";
import { deleteUser } from "./actions";
import { PasswordForm } from "./password-form";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Admin account" };

export default async function AccountPage() {
  const me = await requireStaff();
  const isAdmin = can(me.role, "users.manage");
  const [self, others] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: me.id }, select: { lastLoginAt: true } }),
    isAdmin
      ? prisma.user.findMany({ where: { id: { not: me.id } }, orderBy: { name: "asc" }, select: { id: true, name: true, email: true, role: true, active: true } })
      : Promise.resolve([]),
  ]);

  return (
    <>
      <PageHeader title="Admin account" description={`${me.email} · ${ROLE_LABELS[me.role]} · Last sign-in ${formatDateTime(self.lastLoginAt)}`} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Your details" description="Change the admin name or the email used to sign in." />
          <CardBody>
            <ProfileForm name={me.name} email={me.email} />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Change password" description="At least 10 characters, with upper- and lower-case letters and a number." />
          <CardBody>
            <PasswordForm />
          </CardBody>
        </Card>
      </div>

      {isAdmin && (
        <Card className="mt-6">
          <CardHeader title="Forgot the password?" description="If you cannot sign in, reset it on the server." />
          <CardBody>
            <p className="text-sm text-slate-700">Open the project folder on the server and run:</p>
            <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 px-4 py-3 text-sm text-slate-100">npm run admin:reset-password</pre>
            <p className="mt-2 text-sm text-slate-600">
              It prints a new temporary password for the admin account once, in the terminal only. Sign in with it, then change it here.
            </p>
          </CardBody>
        </Card>
      )}

      {isAdmin && others.length > 0 && (
        <Card className="mt-6">
          <CardHeader
            title={`Old staff accounts (${others.length})`}
            description="Only one admin account is used now. Delete these old accounts. If one has history (decisions, reviews, questions) it is disabled instead."
          />
          <ul className="divide-y divide-slate-200">
            {others.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">
                    {u.name} {!u.active && <span className="text-sm font-normal text-red-600">(disabled)</span>}
                  </p>
                  <p className="break-all text-sm text-slate-500">
                    {u.email} · {ROLE_LABELS[u.role]}
                  </p>
                </div>
                <form action={deleteUser.bind(null, u.id)}>
                  <ConfirmButton
                    message={`Delete ${u.name}? If this account has decisions, reviews or questions on record it will be disabled instead.`}
                    className="inline-flex h-9 items-center rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-700 hover:bg-red-50"
                  >
                    Delete
                  </ConfirmButton>
                </form>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
