import { LogOut } from "lucide-react";
import { getSession, requireUser } from "@/lib/auth/session";
import { revokeOtherSessions } from "@/lib/actions/auth";
import { ROLE_LABELS } from "@/lib/rbac";
import { formatDateTime } from "@/lib/domain/format";
import { Badge, Button, Card, PageHeader, SectionHeading } from "@/components/ui";
import { PasswordForm } from "./password-form";

export default async function AccountPage() {
  const user = await requireUser();
  const session = await getSession();

  return (
    <>
      <PageHeader title="Account" />

      <div className="grid max-w-4xl gap-6 lg:grid-cols-[1.1fr_1fr]">
        <Card className="p-5 sm:p-6">
          <SectionHeading title="Profile" className="mb-4" />
          <dl className="divide-y divide-line text-[13px]">
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted">Name</dt>
              <dd className="font-medium text-ink">{user.name}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted">Email</dt>
              <dd className="font-medium text-ink">{user.email}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted">Role</dt>
              <dd>
                <Badge tone="neutral">{ROLE_LABELS[user.role]}</Badge>
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted">Last sign-in</dt>
              <dd className="tabular text-xs text-muted">{formatDateTime(user.lastLoginAt)}</dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted">Session expires</dt>
              <dd className="tabular text-xs text-muted">{formatDateTime(session?.expiresAt)}</dd>
            </div>
          </dl>

          <form action={revokeOtherSessions} className="mt-5">
            <Button type="submit" variant="secondary" size="sm">
              <LogOut className="size-3.5" /> Sign out other devices
            </Button>
          </form>
        </Card>

        <Card className="p-5 sm:p-6">
          <SectionHeading title="Change password" className="mb-4" />
          <PasswordForm />
        </Card>
      </div>
    </>
  );
}
