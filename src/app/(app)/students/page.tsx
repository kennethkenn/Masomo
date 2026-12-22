import Link from "next/link";
import { ArrowRight, Plus, Search, UserRoundPlus, Users } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, isScopedRole, teacherScope } from "@/lib/rbac";
import {
  STUDENT_STATUSES,
  STUDENT_STATUS_LABELS,
  STUDENT_STATUS_TONES,
  type StudentStatusValue,
} from "@/lib/domain/students";
import {
  Alert,
  Badge,
  Card,
  EmptyState,
  Input,
  MetricStrip,
  PageHeader,
  Select,
  TableShell,
  Td,
  Th,
  buttonStyles,
} from "@/components/ui";
import type { Prisma } from "@/generated/prisma/client";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function valueOf(params: Record<string, string | string[] | undefined>, key: string) {
  const entry = params[key];
  return (Array.isArray(entry) ? entry[0] : entry)?.trim() ?? "";
}

export default async function StudentsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireCapability("students.view");
  const school = await requireSchool();
  const params = await searchParams;
  const canManage = can(user.role, "students.manage");

  const q = valueOf(params, "q");
  const classId = valueOf(params, "class");
  const status = valueOf(params, "status");

  const where: Prisma.StudentWhereInput = { schoolId: school.id };
  if (isScopedRole(user.role)) {
    const scope = teacherScope(user.staff);
    if (scope.classIds.length) {
      where.classId = { in: scope.classIds };
    }
  } else if (classId) {
    where.classId = classId;
  }
  if (STUDENT_STATUSES.includes(status as StudentStatusValue)) {
    where.status = status as StudentStatusValue;
  }
  if (q) {
    where.OR = [
      { firstName: { contains: q, mode: "insensitive" } },
      { lastName: { contains: q, mode: "insensitive" } },
      { admNo: { contains: q, mode: "insensitive" } },
      { guardianName: { contains: q, mode: "insensitive" } },
      { guardianPhone: { contains: q } },
    ];
  }

  const [students, classes, total, active, boarders, unassigned] = await Promise.all([
    db.student.findMany({
      where,
      orderBy: [{ class: { level: "asc" } }, { lastName: "asc" }, { firstName: "asc" }],
      include: { class: { select: { id: true, name: true } } },
      take: 250,
    }),
    db.schoolClass.findMany({
      where: { schoolId: school.id },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    isScopedRole(user.role)
      ? db.student.count({ where })
      : db.student.count({ where: { schoolId: school.id } }),
    isScopedRole(user.role)
      ? db.student.count({ where: { ...where, status: "ACTIVE" } })
      : db.student.count({ where: { schoolId: school.id, status: "ACTIVE" } }),
    isScopedRole(user.role)
      ? db.student.count({ where: { ...where, boarding: "BOARDER" } })
      : db.student.count({ where: { schoolId: school.id, boarding: "BOARDER" } }),
    isScopedRole(user.role)
      ? db.student.count({ where: { ...where, classId: null } })
      : db.student.count({ where: { schoolId: school.id, classId: null } }),
  ]);

  const filtered = Boolean(q || classId || status);
  const error = valueOf(params, "error");
  const deleted = params.deleted === "1";

  return (
    <>
      <PageHeader
        title="Students"
        actions={
          canManage ? (
            <Link href="/students/new" className={buttonStyles("primary")}>
              <UserRoundPlus className="size-3.5" /> Admit learner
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
          <Alert tone="success">Learner record deleted.</Alert>
        </div>
      ) : null}

      <MetricStrip
        className="mb-5"
        items={[
          { label: "Total", value: String(total) },
          { label: "Active", value: String(active) },
          { label: "Boarders", value: String(boarders) },
          {
            label: "Unassigned",
            value: String(unassigned),
            tone: unassigned ? "warning" : "default",
          },
        ]}
      />

      <Card className="overflow-hidden">
        <form method="get" className="flex flex-col gap-2.5 border-b border-line p-3.5 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <Input
              name="q"
              defaultValue={q}
              placeholder="Search name, admission number or guardian…"
              className="pl-8"
              aria-label="Search learners"
            />
          </div>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Select name="class" defaultValue={classId} className="sm:w-44" aria-label="Filter by class">
              <option value="">All classes</option>
              {classes.map((klass) => (
                <option key={klass.id} value={klass.id}>
                  {klass.name}
                </option>
              ))}
            </Select>
            <Select name="status" defaultValue={status} className="sm:w-36" aria-label="Filter by status">
              <option value="">All statuses</option>
              {STUDENT_STATUSES.map((option) => (
                <option key={option} value={option}>
                  {STUDENT_STATUS_LABELS[option]}
                </option>
              ))}
            </Select>
            <button type="submit" className={buttonStyles("secondary")}>
              Apply
            </button>
            {filtered ? (
              <Link href="/students" className={buttonStyles("ghost")}>
                Clear
              </Link>
            ) : null}
          </div>
        </form>

        {students.length ? (
          <TableShell>
            <table className="table mb-0">
              <thead>
                <tr>
                  <Th>Adm no.</Th>
                  <Th>Learner</Th>
                  <Th>Class</Th>
                  <Th>Boarding</Th>
                  <Th>Guardian</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {students.map((student) => {
                  const tone = STUDENT_STATUS_TONES[student.status as StudentStatusValue];
                  return (
                    <tr key={student.id}>
                      <Td>
                        <span className="font-mono text-xs text-muted">{student.admNo}</span>
                      </Td>
                      <Td>
                        <Link href={`/students/${student.id}`} className="block hover:text-brand">
                          <span className="block text-[13px] font-medium text-ink">
                            {student.firstName} {student.lastName}
                          </span>
                          {student.upi ? (
                            <span className="block text-xs text-muted">UPI {student.upi}</span>
                          ) : null}
                        </Link>
                      </Td>
                      <Td>
                        {student.class ? (
                          <span className="text-[13px] text-ink">{student.class.name}</span>
                        ) : (
                          <Badge tone="warning">Unassigned</Badge>
                        )}
                      </Td>
                      <Td>
                        <span className="text-xs text-muted">
                          {student.boarding === "BOARDER" ? "Boarder" : "Day"}
                        </span>
                      </Td>
                      <Td>
                        <span className="block text-[13px] text-ink">{student.guardianName || "—"}</span>
                        {student.guardianPhone ? (
                          <span className="block text-xs text-muted">{student.guardianPhone}</span>
                        ) : null}
                      </Td>
                      <Td>
                        <Badge tone={tone}>{STUDENT_STATUS_LABELS[student.status as StudentStatusValue]}</Badge>
                      </Td>
                      <Td className="text-right">
                        <Link
                          href={`/students/${student.id}`}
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
              title={filtered ? "No learners match" : "No learners yet"}
              description={
                filtered
                  ? "Try a different search term, class or status."
                  : "Admit the first learner to start building the roll."
              }
              action={
                filtered ? (
                  <Link href="/students" className={buttonStyles("secondary", "sm")}>
                    Clear filters
                  </Link>
                ) : canManage ? (
                  <Link href="/students/new" className={buttonStyles("primary", "sm")}>
                    <Plus className="size-3.5" /> Admit learner
                  </Link>
                ) : null
              }
            />
          </div>
        )}
      </Card>

      {students.length >= 250 ? (
        <p className="mt-3 text-xs text-muted">
          Showing the first 250 matches. Narrow the search to see more.
        </p>
      ) : null}
    </>
  );
}
