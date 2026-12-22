import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, isScopedRole, requireModule, teacherScope } from "@/lib/rbac";
import { formatDate, formatDateTime } from "@/lib/domain/format";
import { todayInNairobi } from "@/lib/domain/attendance";
import {
  DISCIPLINE_SEVERITY_LABELS,
  DISCIPLINE_SEVERITY_TONES,
  DISCIPLINE_STATUS_LABELS,
  DISCIPLINE_STATUS_TONES,
  type DisciplineSeverityValue,
  type DisciplineStatusValue,
} from "@/lib/domain/operations";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  MetricStrip,
  PageHeader,
  SectionHeading,
  Select,
  TableShell,
  Td,
  Th,
  buttonStyles,
} from "@/components/ui";
import { DisciplineForm } from "./discipline-form";
import {
  deleteDisciplineRecord,
  reopenDisciplineRecord,
  resolveDisciplineRecord,
} from "./actions";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) || "";
}

export default async function DisciplinePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireCapability("discipline.view");
  const school = await requireSchool();
  if (!requireModule(school.modules, "DISCIPLINE")) redirect("/forbidden");
  const params = await searchParams;
  const canManage = can(user.role, "discipline.manage");
  const scoped = isScopedRole(user.role);
  const scope = scoped && user.staff ? teacherScope(user.staff) : { classIds: [], subjectIds: [] };

  const classes = await db.schoolClass.findMany({
    where: { schoolId: school.id, ...(scoped ? { id: { in: scope.classIds } } : {}) },
    orderBy: [{ level: "asc" }, { name: "asc" }],
    select: { id: true, name: true },
  });

  const requestedClass = one(params.classId);
  const selectedClassId = classes.some((klass) => klass.id === requestedClass)
    ? requestedClass
    : "";
  const allowedClassIds = scoped
    ? selectedClassId
      ? [selectedClassId]
      : scope.classIds
    : selectedClassId
      ? [selectedClassId]
      : [];
  const classFilter = allowedClassIds.length
    ? { student: { classId: { in: allowedClassIds } } }
    : scoped
      ? { student: { classId: { in: [] as string[] } } }
      : {};

  const requestedStatus = one(params.status);
  const statusFilter = ["OPEN", "RESOLVED"].includes(requestedStatus) ? requestedStatus : "";

  const [students, records] = await Promise.all([
    db.student.findMany({
      where: {
        schoolId: school.id,
        status: "ACTIVE",
        ...(scoped ? { classId: { in: selectedClassId ? [selectedClassId] : scope.classIds } } : selectedClassId ? { classId: selectedClassId } : {}),
      },
      orderBy: [{ class: { level: "asc" } }, { lastName: "asc" }, { firstName: "asc" }],
      select: {
        id: true,
        admNo: true,
        firstName: true,
        lastName: true,
        classId: true,
        class: { select: { name: true } },
      },
    }),
    db.disciplineRecord.findMany({
      where: { schoolId: school.id, ...classFilter },
      orderBy: [{ status: "asc" }, { incidentDate: "desc" }, { createdAt: "desc" }],
      include: {
        student: {
          select: {
            id: true,
            admNo: true,
            firstName: true,
            lastName: true,
            class: { select: { name: true } },
          },
        },
        reportedBy: { select: { name: true } },
      },
    }),
  ]);

  const visibleRecords = statusFilter ? records.filter((record) => record.status === statusFilter) : records;
  const openCount = records.filter((record) => record.status === "OPEN").length;
  const resolvedCount = records.filter((record) => record.status === "RESOLVED").length;
  const seriousOpen = records.filter(
    (record) => record.status === "OPEN" && record.severity === "SERIOUS",
  ).length;
  const today = todayInNairobi();

  const notice = one(params.created)
    ? "Incident recorded."
    : one(params.resolved)
      ? "Incident marked as resolved."
      : one(params.reopened)
        ? "Incident reopened."
        : one(params.deleted)
          ? "Incident record deleted."
          : null;
  const error = one(params.error) || null;

  return (
    <>
      <PageHeader
        title="Discipline"
        description="Student conduct records, incidents and follow-up actions."
        meta={
          scoped ? (
            <Badge tone="neutral">Showing learners in your assigned classes</Badge>
          ) : undefined
        }
      />

      {notice ? (
        <div className="mb-4">
          <Alert tone="success">{notice}</Alert>
        </div>
      ) : null}
      {error ? (
        <div className="mb-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}

      <MetricStrip
        className="mb-5"
        items={[
          { label: "Open cases", value: String(openCount), tone: openCount > 0 ? "warning" : "default" },
          { label: "Resolved", value: String(resolvedCount), tone: "success" },
          { label: "Serious open", value: String(seriousOpen), tone: seriousOpen > 0 ? "danger" : "default" },
          { label: "Total records", value: String(records.length), hint: "Visible to your role" },
        ]}
      />

      <div className="grid gap-5 xl:grid-cols-[1fr_2fr]">
        <div className="space-y-5">
          {canManage ? (
            <Card className="overflow-hidden">
              <div className="border-b border-line px-5 py-3.5">
                <SectionHeading
                  title="Record an incident"
                  description="Log conduct concerns and actions taken."
                />
              </div>
              {students.length ? (
                <DisciplineForm
                  students={students.map((student) => ({
                    id: student.id,
                    admNo: student.admNo,
                    firstName: student.firstName,
                    lastName: student.lastName,
                    className: student.class?.name ?? "Unassigned",
                  }))}
                  today={today}
                />
              ) : (
                <div className="p-5">
                  <Alert tone="warning">
                    {scoped
                      ? "You have no active learners in your assigned classes yet."
                      : "Add active learners before recording discipline incidents."}
                  </Alert>
                </div>
              )}
            </Card>
          ) : null}
        </div>

        <div className="space-y-4">
          <form method="get" className="flex flex-wrap items-center gap-2">
            <Select
              name="classId"
              defaultValue={selectedClassId}
              aria-label="Class"
              className="w-auto min-w-40"
            >
              <option value="">All classes</option>
              {classes.map((klass) => (
                <option key={klass.id} value={klass.id}>
                  {klass.name}
                </option>
              ))}
            </Select>
            <Select
              name="status"
              defaultValue={statusFilter}
              aria-label="Status"
              className="w-auto min-w-36"
            >
              <option value="">All statuses</option>
              <option value="OPEN">Open</option>
              <option value="RESOLVED">Resolved</option>
            </Select>
            <button type="submit" className={buttonStyles("secondary", "sm")}>
              Filter
            </button>
          </form>

          <Card className="overflow-hidden">
            <TableShell>
              <table className="table table-hover mb-0 text-left text-sm">
                <thead>
                  <tr>
                    <Th>Learner &amp; incident</Th>
                    <Th>Date</Th>
                    <Th>Severity</Th>
                    <Th>Status</Th>
                    <Th className="text-right">Actions</Th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRecords.length ? (
                    visibleRecords.map((record) => {
                      const severity = record.severity as DisciplineSeverityValue;
                      const status = record.status as DisciplineStatusValue;
                      return (
                        <tr key={record.id} className="align-top">
                          <Td>
                            <Link
                              href={`/students/${record.student.id}`}
                              className="text-sm font-medium text-ink hover:text-brand"
                            >
                              {record.student.firstName} {record.student.lastName}
                            </Link>
                            <p className="text-xs text-muted">
                              {record.student.admNo} · {record.student.class?.name ?? "Unassigned"}
                            </p>
                            <p className="mt-1 text-xs font-semibold text-ink">{record.category}</p>
                            <p className="mt-1 max-w-md whitespace-pre-line text-xs text-muted">
                              {record.description}
                            </p>
                            {record.actionTaken ? (
                              <p className="mt-1 max-w-md whitespace-pre-line text-xs text-muted">
                                <span className="font-semibold text-ink">Action:</span>{" "}
                                {record.actionTaken}
                              </p>
                            ) : null}
                          </Td>
                          <Td>
                            <span className="whitespace-nowrap text-xs text-muted">
                              {formatDate(record.incidentDate)}
                            </span>
                            <p className="mt-0.5 text-[11px] text-muted">
                              {record.resolvedAt
                                ? `Resolved ${formatDateTime(record.resolvedAt)}`
                                : `Logged ${formatDateTime(record.createdAt)}`}
                            </p>
                            {record.reportedBy ? (
                              <p className="mt-0.5 text-[11px] text-muted">
                                By {record.reportedBy.name}
                              </p>
                            ) : null}
                          </Td>
                          <Td>
                            <Badge tone={DISCIPLINE_SEVERITY_TONES[severity]}>
                              {DISCIPLINE_SEVERITY_LABELS[severity]}
                            </Badge>
                          </Td>
                          <Td>
                            <Badge tone={DISCIPLINE_STATUS_TONES[status]}>
                              {DISCIPLINE_STATUS_LABELS[status]}
                            </Badge>
                          </Td>
                          <Td className="text-right">
                            {canManage ? (
                              <div className="flex flex-wrap justify-end gap-1.5">
                                {status === "OPEN" ? (
                                  <form action={resolveDisciplineRecord}>
                                    <input type="hidden" name="id" value={record.id} />
                                    <Button type="submit" variant="secondary" size="sm">
                                      Resolve
                                    </Button>
                                  </form>
                                ) : (
                                  <form action={reopenDisciplineRecord}>
                                    <input type="hidden" name="id" value={record.id} />
                                    <Button type="submit" variant="ghost" size="sm">
                                      Reopen
                                    </Button>
                                  </form>
                                )}
                                <form action={deleteDisciplineRecord}>
                                  <input type="hidden" name="id" value={record.id} />
                                  <Button
                                    type="submit"
                                    variant="ghost"
                                    size="sm"
                                    className="text-danger hover:text-danger"
                                  >
                                    Delete
                                  </Button>
                                </form>
                              </div>
                            ) : (
                              <span className="text-xs text-muted">View only</span>
                            )}
                          </Td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-10">
                        <EmptyState
                          icon={ShieldAlert}
                          title="No discipline records"
                          description={
                            statusFilter || selectedClassId
                              ? "No incidents match the selected filters."
                              : "Recorded incidents will appear here with their status and action taken."
                          }
                        />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </TableShell>
          </Card>
        </div>
      </div>
    </>
  );
}
