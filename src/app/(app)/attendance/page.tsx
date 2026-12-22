import { redirect } from "next/navigation";
import { CalendarCheck2, CalendarDays, Users } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, isScopedRole, teacherScope } from "@/lib/rbac";
import { dateInputValue, formatDate } from "@/lib/domain/format";
import {
  ATTENDANCE_STATUSES,
  parseAttendanceDate,
  todayInNairobi,
  type AttendanceStatusValue,
} from "@/lib/domain/attendance";
import {
  Alert,
  Badge,
  Card,
  EmptyState,
  MetricStrip,
  PageHeader,
  SectionHeading,
  Select,
  buttonStyles,
} from "@/components/ui";
import { AttendanceForm } from "./attendance-form";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) || "";
}

function dateKey(date: Date) {
  return dateInputValue(date);
}

export default async function AttendancePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireCapability("attendance.view");
  const school = await requireSchool();
  const params = await searchParams;
  const canManage = can(user.role, "attendance.manage");
  const scoped = isScopedRole(user.role);
  const scope = scoped && user.staff ? teacherScope(user.staff) : { classIds: [], subjectIds: [] };

  const classes = await db.schoolClass.findMany({
    where: {
      schoolId: school.id,
      ...(scoped ? { id: { in: scope.classIds } } : {}),
    },
    orderBy: [{ level: "asc" }, { name: "asc" }],
    select: { id: true, name: true, level: true },
  });

  const today = todayInNairobi();
  const requestedDate = one(params.date);
  const parsedRequested = parseAttendanceDate(requestedDate);
  const dateStr = parsedRequested && requestedDate <= today ? requestedDate : today;
  const dateValue = parseAttendanceDate(dateStr) ?? new Date(`${today}T00:00:00.000Z`);

  const requestedClassId = one(params.classId);
  const selectedClassId = classes.some((klass) => klass.id === requestedClassId)
    ? requestedClassId
    : (classes[0]?.id ?? "");
  const selectedClass = classes.find((klass) => klass.id === selectedClassId) ?? null;

  if (!classes.length) {
    return (
      <>
        <PageHeader title="Attendance" />
        <Alert tone="warning">
          {scoped
            ? "You have not been assigned to any classes yet. Ask the director of studies to allocate your classes before taking attendance."
            : "No classes exist yet. Add classes and admit learners before taking attendance."}
        </Alert>
      </>
    );
  }

  const students = selectedClassId
    ? await db.student.findMany({
        where: { schoolId: school.id, classId: selectedClassId, status: "ACTIVE" },
        orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
        select: { id: true, admNo: true, firstName: true, lastName: true },
      })
    : [];

  const [existing, recent] = selectedClassId
    ? await Promise.all([
        db.attendance.findMany({
          where: {
            schoolId: school.id,
            classId: selectedClassId,
            date: dateValue,
            studentId: { in: students.map((student) => student.id) },
          },
          select: { studentId: true, status: true },
        }),
        db.attendance.findMany({
          where: {
            schoolId: school.id,
            classId: selectedClassId,
            date: { lte: dateValue },
          },
          orderBy: { date: "desc" },
          take: 500,
          select: { date: true, status: true },
        }),
      ])
    : [[], []];

  const initialStatuses: Record<string, AttendanceStatusValue> = {};
  for (const record of existing) {
    initialStatuses[record.studentId] = record.status as AttendanceStatusValue;
  }

  const savedCounts: Record<AttendanceStatusValue, number> = {
    PRESENT: 0,
    ABSENT: 0,
    LATE: 0,
    EXCUSED: 0,
  };
  for (const record of existing) {
    savedCounts[record.status as AttendanceStatusValue] += 1;
  }
  const unmarked = Math.max(0, students.length - existing.length);

  const dayMap = new Map<
    string,
    { date: Date; present: number; absent: number; late: number; excused: number; total: number }
  >();
  for (const record of recent) {
    const key = dateKey(record.date);
    const bucket = dayMap.get(key) ?? {
      date: record.date,
      present: 0,
      absent: 0,
      late: 0,
      excused: 0,
      total: 0,
    };
    bucket.total += 1;
    if (record.status === "PRESENT") bucket.present += 1;
    else if (record.status === "ABSENT") bucket.absent += 1;
    else if (record.status === "LATE") bucket.late += 1;
    else if (record.status === "EXCUSED") bucket.excused += 1;
    dayMap.set(key, bucket);
  }
  const recentDays = [...dayMap.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .slice(0, 7)
    .map(([, value]) => value);

  return (
    <>
      <PageHeader
        title="Attendance"
        description={`${selectedClass?.name ?? "Class"} · ${formatDate(dateValue, "long")}`}
        meta={<Badge tone="neutral">{students.length} active learners</Badge>}
        actions={
          canManage ? (
            <span className="inline-flex items-center gap-2 text-xs text-muted">
              <CalendarCheck2 className="size-3.5" /> Daily register
            </span>
          ) : null
        }
      />

      <form method="get" className="mb-5 flex flex-wrap items-end gap-2">
        <label className="text-xs font-semibold text-muted">
          Date
          <input
            type="date"
            name="date"
            defaultValue={dateStr}
            max={today}
            className="form-control mt-1 block h-9 w-auto text-xs"
          />
        </label>
        {classes.length > 1 || !scoped ? (
          <label className="text-xs font-semibold text-muted">
            Class
            <Select
              name="classId"
              defaultValue={selectedClassId}
              aria-label="Class"
              className="mt-1 w-auto min-w-44"
            >
              {classes.map((klass) => (
                <option key={klass.id} value={klass.id}>
                  {klass.name}
                </option>
              ))}
            </Select>
          </label>
        ) : null}
        <button type="submit" className={buttonStyles("secondary", "sm")}>
          Show register
        </button>
      </form>

      <MetricStrip
        className="mb-5"
        items={[
          {
            label: "Present",
            value: String(savedCounts.PRESENT),
            hint: `${existing.length} of ${students.length} marked · ${unmarked} unmarked`,
          },
          { label: "Late", value: String(savedCounts.LATE), tone: savedCounts.LATE > 0 ? "warning" : "default" },
          { label: "Absent", value: String(savedCounts.ABSENT), tone: savedCounts.ABSENT > 0 ? "danger" : "default" },
          { label: "Excused", value: String(savedCounts.EXCUSED) },
        ]}
      />

      <div className="grid gap-5 xl:grid-cols-[1.7fr_1fr]">
        <div>
          {!students.length ? (
            <Card className="p-6">
              <EmptyState
                icon={Users}
                title="No active learners in this class"
                description="Admit learners or assign them to this class before taking attendance."
                action={
                  can(user.role, "students.manage") ? (
                    <a href="/students/new" className={buttonStyles("primary", "sm")}>
                      Admit learner
                    </a>
                  ) : null
                }
              />
            </Card>
          ) : canManage ? (
            <Card className="overflow-hidden">
              <AttendanceForm
                key={`${selectedClassId}:${dateStr}`}
                classId={selectedClassId}
                className={selectedClass?.name ?? "Class"}
                date={dateStr}
                students={students}
                initialStatuses={initialStatuses}
              />
            </Card>
          ) : (
            <Card className="overflow-hidden">
              <div className="divide-y divide-line">
                {students.map((student) => {
                  const status = initialStatuses[student.id];
                  return (
                    <div key={student.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                      <span className="text-[13px] text-ink">
                        {student.firstName} {student.lastName}
                      </span>
                      <Badge tone={status === "PRESENT" ? "success" : status === "ABSENT" ? "danger" : "neutral"}>
                        {status ? status.charAt(0) + status.slice(1).toLowerCase() : "Unmarked"}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>

        <Card className="h-fit overflow-hidden">
          <div className="border-b border-line px-5 py-3.5">
            <SectionHeading
              title="Recent register days"
              description={`${selectedClass?.name ?? "Class"} · most recent recorded days`}
            />
          </div>
          {recentDays.length ? (
            <div className="divide-y divide-line">
              {recentDays.map((day) => (
                <div key={dateKey(day.date)} className="flex items-center justify-between gap-3 px-5 py-2.5">
                  <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                    <CalendarDays className="size-3.5" /> {formatDate(day.date)}
                  </span>
                  <span className="flex flex-wrap items-center justify-end gap-1">
                    <Badge tone="success">P {day.present}</Badge>
                    {day.late ? <Badge tone="warning">L {day.late}</Badge> : null}
                    {day.absent ? <Badge tone="danger">A {day.absent}</Badge> : null}
                    {day.excused ? <Badge tone="neutral">E {day.excused}</Badge> : null}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="px-5 py-6 text-xs text-muted">No attendance has been recorded for this class yet.</p>
          )}
        </Card>
      </div>
    </>
  );
}
