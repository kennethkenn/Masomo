import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  KeyRound,
  LogOut,
  ShieldAlert,
  Trash2,
  UserCog,
} from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { ROLE_LABELS, type Role } from "@/lib/rbac";
import { formatDateTime } from "@/lib/domain/format";
import {
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  PageHeader,
  SectionHeading,
} from "@/components/ui";
import { initials } from "@/lib/utils";
import { deleteAccount, revokeAccountSessions } from "../actions";
import { AccountForm } from "../account-form";
import { PasswordResetForm } from "../password-reset-form";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function noticeFor(params: Record<string, string | string[] | undefined>) {
  const value = (key: string) => {
    const entry = params[key];
    return Array.isArray(entry) ? entry[0] : entry;
  };
  if (value("error")) return { tone: "danger" as const, message: value("error")! };
  if (value("created")) return { tone: "success" as const, message: "Account created." };
  if (value("sessions")) return { tone: "success" as const, message: "Every session has been signed out." };
  return null;
}

export default async function AccountDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  const actor = await requireCapability("accounts.manage");
  const school = await requireSchool();
  const { id } = await params;
  const query = await searchParams;
  const notice = noticeFor(query);

  const target = await db.user.findFirst({
    where: { id, schoolId: school.id },
    include: {
      staff: { select: { id: true, name: true, role: true } },
      _count: { select: { sessions: true } },
    },
  });
  if (!target) notFound();

  const staff = await db.staffMember.findMany({
    where: {
      schoolId: school.id,
      OR: [{ user: { is: null } }, { user: { id: target.id } }],
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  const isSelf = target.id === actor.id;

  return (
    <>
      <PageHeader
        eyebrow={ROLE_LABELS[target.role as Role]}
        title={target.name}
        description={target.email}
        meta={
          <>
            <Badge tone={target.status === "ACTIVE" ? "success" : "danger"}>
              {target.status === "ACTIVE" ? "Active" : "Suspended"}
            </Badge>
            {target.mustChangePassword ? <Badge tone="warning">Temporary password</Badge> : null}
            {isSelf ? <Badge tone="brand">This is you</Badge> : null}
          </>
        }
      />

      {notice ? (
        <div className="mb-5">
          <Alert tone={notice.tone}>{notice.message}</Alert>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Card className="p-6">
            <SectionHeading
              title="Account details"
              description="Role and status take effect immediately."
              className="mb-5"
            />
            <AccountForm
              mode="edit"
              staffOptions={staff}
              account={{
                id: target.id,
                name: target.name,
                email: target.email,
                role: target.role,
                status: target.status,
                staffId: target.staffId,
              }}
            />
          </Card>

          <Card className="p-6">
            <SectionHeading
              title="Reset password"
              description="Set a temporary password and sign out every other device."
            />
            <div className="mt-4">
              <PasswordResetForm accountId={target.id} name={target.name} />
            </div>
          </Card>

          <Card className="border-[var(--bs-danger-border-subtle)] p-6">
            <SectionHeading title="Delete account" description="Removes the login but keeps the staff record." />
            {isSelf ? (
              <p className="mt-3 rounded-md bg-[var(--bs-danger-bg-subtle)] px-3 py-2.5 text-xs leading-5 text-[var(--bs-danger-text-emphasis)]">
                You cannot delete the account you are signed in with.
              </p>
            ) : (
              <details className="mt-3 rounded-md border border-line bg-canvas/60 px-3 py-2.5">
                <summary className="cursor-pointer text-xs font-semibold text-danger">
                  I understand - show delete button
                </summary>
                <form action={deleteAccount} className="mt-3">
                  <input type="hidden" name="id" value={target.id} />
                  <Button type="submit" variant="danger" size="sm" className="w-full">
                    <Trash2 className="size-3.5" /> Delete {target.name}&apos;s account
                  </Button>
                </form>
              </details>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-6">
            <div className="flex items-center gap-3">
              <Avatar initials={initials(target.name)} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{target.name}</p>
                <p className="truncate text-xs text-muted">{target.email}</p>
                <p className="mt-1 text-xs font-bold uppercase text-brand">
                  {ROLE_LABELS[target.role as Role]}
                </p>
              </div>
            </div>

            <dl className="mt-5 space-y-3 text-xs">
              {[
                ["Created", formatDateTime(target.createdAt)],
                ["Last sign-in", target.lastLoginAt ? formatDateTime(target.lastLoginAt) : "Never"],
                ["Failed attempts", String(target.failedAttempts)],
                ["Locked until", target.lockedUntil ? formatDateTime(target.lockedUntil) : "Not locked"],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <dt className="text-muted">{label}</dt>
                  <dd className="font-medium text-ink">{value}</dd>
                </div>
              ))}
            </dl>

            {target.staff ? (
              <div className="mt-4 rounded-md border border-line bg-canvas/50 px-3 py-2.5 text-xs">
                <p className="text-xs font-bold uppercase text-muted">
                  Linked staff record
                </p>
                <Link href={`/staff/${target.staff.id}`} className="mt-1 inline-flex items-center gap-1.5 font-semibold text-brand hover:underline">
                  <UserCog className="size-3.5" /> {target.staff.name}
                </Link>
              </div>
            ) : null}
          </Card>

          <Card className="p-6">
            <SectionHeading title="Sessions" description="Devices currently signed in." />
            <div className="mt-4 flex items-center justify-between rounded-md border border-line bg-canvas/60 px-3 py-2.5 text-xs">
              <span className="inline-flex items-center gap-2 text-muted">
                <CalendarDays className="size-3.5" /> Active sessions
              </span>
              <span className="tabular font-semibold text-ink">{target._count.sessions}</span>
            </div>
            <form action={revokeAccountSessions} className="mt-3">
              <input type="hidden" name="id" value={target.id} />
              <Button type="submit" variant="secondary" size="sm" className="w-full">
                <LogOut className="size-3.5" /> Sign out every device
              </Button>
            </form>
            {isSelf ? (
              <p className="mt-2 text-xs leading-5 text-muted">
                Signing out every device includes this one, so you will return to the login screen.
              </p>
            ) : null}
          </Card>

          <Card className="p-6">
            <SectionHeading title="Security notes" description="How this account is protected." />
            <ul className="mt-3 space-y-2 text-xs leading-5 text-muted">
              <li className="flex items-start gap-2">
                <KeyRound className="mt-0.5 size-3.5 shrink-0" />
                Passwords are hashed with bcrypt; nobody can read them.
              </li>
              <li className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 size-3.5 shrink-0" />
                Five failed attempts lock the account for 15 minutes.
              </li>
              <li className="flex items-start gap-2">
                <LogOut className="mt-0.5 size-3.5 shrink-0" />
                Suspending an account ends its sessions immediately.
              </li>
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
