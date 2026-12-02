import { requireStaff } from "@/lib/auth";
import { ROLE_LABELS } from "@/lib/permissions";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { PasswordForm } from "./password-form";

export const metadata = { title: "My account" };

export default async function AccountPage() {
  const me = await requireStaff();
  return (
    <>
      <PageHeader title="My account" description={`${me.email} · ${ROLE_LABELS[me.role]}`} />
      <Card className="max-w-lg">
        <CardHeader title="Change password" />
        <CardBody>
          <PasswordForm />
        </CardBody>
      </Card>
    </>
  );
}
