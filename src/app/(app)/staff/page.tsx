import Link from "next/link";
import { ArrowRight, Plus, Search, Users } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, ROLE_LABELS, type Role } from "@/lib/rbac";
import {
  STAFF_STATUS_LABELS,
  STAFF_STATUS_TONES,
  type StaffStatusValue,
} from "@/lib/domain/staff";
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

export default async function StaffPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireCapability("staff.view");
  const school = await requireSchool();
  const params = await searchParams;
  const canManage = can(user.role, "staff.manage");
  const q = (Array.isArray(params.q) ? params.q[0] : params.q)?.trim() ?? "";
  const deleted = params.deleted === "1";
  const error = Array.isArray(params.error) ? params.error[0] : params.error;

  const where: Prisma.StaffMemberWhereInput = { schoolId: school.id };
  if (q) {
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { tsc: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
    ];
  }

  const [staff, total, teachers, onLeave, classTeachers] = await Promise.all([
    db.staffMember.findMany({
      where,
      orderBy: [{ role: "asc" }, { name: "asc" }],
      include: {
        user: { select: { id: true, email: true, status: true } },
        _count: { select: { subjects: true, classes: true, classTeacherOf: true, lessons: true } },
      },
    }),
    db.staffMember.count({ where: { schoolId: school.id } }),
    db.staffMember.count({ where: { schoolId: school.id, role: "TEACHER" } }),
    db.staffMember.count({ where: { schoolId: school.id, status: "ON_LEAVE" } }),
    db.staffMember.count({ where: { schoolId: school.id, classTeacherOf: { some: {} } } }),
  ]);

  return (
    <>
      <PageHeader
        title="Staff"
        actions={
          canManage ? (
            <Link href="/staff/new" className={buttonStyles("primary")}>
              <Plus className="size-3.5" /> Add staff
            </Link>
          ) : null
        }
      />

      {error ? (
        <div className="mb-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}
      {deleted ? (
        <div className="mb-4">
          <Alert tone="success">Staff record deleted.</Alert>
        </div>
      ) : null}

      <MetricStrip
        className="mb-5"
        items={[
          { label: "Total", value: String(total) },
          { label: "Teachers", value: String(teachers) },
          { label: "Class teachers", value: String(classTeachers) },
          {
            label: "On leave",
            value: String(onLeave),
            tone: onLeave ? "warning" : "default",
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
              placeholder="Search name, TSC number or email…"
              className="pl-8"
              aria-label="Search staff"
            />
          </div>
          <button type="submit" className={buttonStyles("secondary")}>
            Search
          </button>
          {q ? (
            <Link href="/staff" className={buttonStyles("ghost")}>
              Clear
            </Link>
          ) : null}
        </form>

        {staff.length ? (
          <TableShell>
            <table className="table mb-0">
              <thead>
                <tr>
                  <Th>Name</Th>
                  <Th>Role</Th>
                  <Th>TSC</Th>
                  <Th>Contact</Th>
                  <Th>Load</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {staff.map((member) => {
                  const tone = STAFF_STATUS_TONES[member.status as StaffStatusValue];
                  return (
                    <tr key={member.id}>
                      <Td>
                        <Link href={`/staff/${member.id}`} className="flex items-center gap-2.5 hover:text-brand">
                          <Avatar initials={member.initials || initials(member.name)} size="sm" />
                          <span>
                            <span className="block text-[13px] font-medium text-ink">
                              {member.name}
                            </span>
                            <span className="block text-xs text-muted">
                              {member.user ? "Login active" : "No login"}
                            </span>
                          </span>
                        </Link>
                      </Td>
                      <Td>
                        <span className="text-[13px] text-ink">{ROLE_LABELS[member.role as Role]}</span>
                      </Td>
                      <Td>
                        <span className="font-mono text-xs text-muted">{member.tsc || "-"}</span>
                      </Td>
                      <Td>
                        <span className="block text-[13px] text-ink">{member.phone || "-"}</span>
                        {member.email ? (
                          <span className="block text-xs text-muted">{member.email}</span>
                        ) : null}
                      </Td>
                      <Td>
                        <span className="text-xs text-muted">
                          {member._count.subjects} subj · {member._count.classes} cls
                        </span>
                      </Td>
                      <Td>
                        <Badge tone={tone}>{STAFF_STATUS_LABELS[member.status as StaffStatusValue]}</Badge>
                      </Td>
                      <Td className="text-right">
                        <Link
                          href={`/staff/${member.id}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink"
                        >
                          View <ArrowRight className="size-3" />
                        </Link>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableShell>
        ) : (
          <div className="p-5">
            <EmptyState
              icon={Users}
              title={q ? "No staff match" : "No staff records yet"}
              description={
                q
                  ? "Try a different name, TSC number or email."
                  : "Add teachers and support staff."
              }
              action={
                q ? (
                  <Link href="/staff" className={buttonStyles("secondary", "sm")}>
                    Clear search
                  </Link>
                ) : canManage ? (
                  <Link href="/staff/new" className={buttonStyles("primary", "sm")}>
                    <Plus className="size-3.5" /> Add staff
                  </Link>
                ) : null
              }
            />
          </div>
        )}
      </Card>
    </>
  );
}
