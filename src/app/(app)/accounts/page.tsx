import Link from "next/link";
import { ArrowRight, Plus, Search, UserCog } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { ROLE_LABELS, type Role } from "@/lib/rbac";
import { formatDate } from "@/lib/domain/format";
import {
  Alert,
  Avatar,
  Badge,
  Card,
  EmptyState,
  Input,
  MetricStrip,
  PageHeader,
  TableShell,
  Td,
  Th,
  buttonStyles,
} from "@/components/ui";
import { initials } from "@/lib/utils";
import type { Prisma } from "@/generated/prisma/client";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function AccountsPage({ searchParams }: { searchParams: SearchParams }) {
  await requireCapability("accounts.manage");
  const school = await requireSchool();
  const params = await searchParams;
  const q = (Array.isArray(params.q) ? params.q[0] : params.q)?.trim() ?? "";
  const deleted = params.deleted === "1";
  const error = Array.isArray(params.error) ? params.error[0] : params.error;

  const where: Prisma.UserWhereInput = { schoolId: school.id };
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
    ];
  }

  const [users, total, active, suspended, mustChange] = await Promise.all([
    db.user.findMany({
      where,
      orderBy: [{ role: "asc" }, { name: "asc" }],
      include: {
        staff: { select: { id: true, name: true } },
        _count: { select: { sessions: true } },
      },
    }),
    db.user.count({ where: { schoolId: school.id } }),
    db.user.count({ where: { schoolId: school.id, status: "ACTIVE" } }),
    db.user.count({ where: { schoolId: school.id, status: "SUSPENDED" } }),
    db.user.count({ where: { schoolId: school.id, mustChangePassword: true } }),
  ]);

  return (
    <>
      <PageHeader
        title="Accounts"
        actions={
          <Link href="/accounts/new" className={buttonStyles("primary")}>
            <Plus className="size-3.5" /> Add account
          </Link>
        }
      />

      {error ? (
        <div className="mb-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}
      {deleted ? (
        <div className="mb-4">
          <Alert tone="success">Account deleted.</Alert>
        </div>
      ) : null}

      <MetricStrip
        className="mb-5"
        items={[
          { label: "Total", value: String(total) },
          { label: "Active", value: String(active) },
          {
            label: "Suspended",
            value: String(suspended),
            tone: suspended ? "danger" : "default",
          },
          {
            label: "Temp password",
            value: String(mustChange),
            tone: mustChange ? "warning" : "default",
          },
        ]}
      />

      <Card className="overflow-hidden">
        <form method="get" className="flex flex-col gap-2.5 border-b border-line p-3.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <Input
              name="q"
              defaultValue={q}
              placeholder="Search name or email…"
              className="pl-8"
              aria-label="Search accounts"
            />
          </div>
          <button type="submit" className={buttonStyles("secondary")}>
            Search
          </button>
          {q ? (
            <Link href="/accounts" className={buttonStyles("ghost")}>
              Clear
            </Link>
          ) : null}
        </form>

        {users.length ? (
          <TableShell>
            <table className="table mb-0">
              <thead>
                <tr>
                  <Th>Account</Th>
                  <Th>Role</Th>
                  <Th>Staff link</Th>
                  <Th>Status</Th>
                  <Th>Last sign-in</Th>
                  <Th className="text-right">Sessions</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <Td>
                      <Link href={`/accounts/${user.id}`} className="flex items-center gap-2.5 hover:text-brand">
                        <Avatar initials={initials(user.name)} size="sm" />
                        <span className="min-w-0">
                          <span className="block truncate text-[13px] font-medium text-ink">
                            {user.name}
                          </span>
                          <span className="block truncate text-xs text-muted">{user.email}</span>
                        </span>
                      </Link>
                    </Td>
                    <Td>
                      <span className="text-[13px] text-ink">{ROLE_LABELS[user.role as Role]}</span>
                    </Td>
                    <Td>
                      {user.staff ? (
                        <Link href={`/staff/${user.staff.id}`} className="text-xs font-medium text-brand hover:underline">
                          {user.staff.name}
                        </Link>
                      ) : (
                        <span className="text-xs text-muted">-</span>
                      )}
                    </Td>
                    <Td>
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={user.status === "ACTIVE" ? "success" : "danger"}>
                          {user.status === "ACTIVE" ? "Active" : "Suspended"}
                        </Badge>
                        {user.mustChangePassword ? <Badge tone="warning">Temp password</Badge> : null}
                      </div>
                    </Td>
                    <Td>
                      <span className="tabular text-xs text-muted">
                        {user.lastLoginAt ? formatDate(user.lastLoginAt) : "Never"}
                      </span>
                    </Td>
                    <Td className="text-right">
                      <span className="tabular text-xs text-ink">{user._count.sessions}</span>
                    </Td>
                    <Td className="text-right">
                      <Link
                        href={`/accounts/${user.id}`}
                        className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink"
                      >
                        Manage <ArrowRight className="size-3" />
                      </Link>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableShell>
        ) : (
          <div className="p-5">
            <EmptyState
              icon={UserCog}
              title={q ? "No accounts match" : "No accounts yet"}
              description={
                q ? "Try a different name or email." : "Create logins for staff members."
              }
              action={
                q ? (
                  <Link href="/accounts" className={buttonStyles("secondary", "sm")}>
                    Clear search
                  </Link>
                ) : (
                  <Link href="/accounts/new" className={buttonStyles("primary", "sm")}>
                    <Plus className="size-3.5" /> Add account
                  </Link>
                )
              }
            />
          </div>
        )}
      </Card>
    </>
  );
}
