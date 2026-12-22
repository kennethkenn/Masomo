import Link from "next/link";
import { ArrowRight, CalendarDays, ClipboardCheck, Users, Wallet } from "lucide-react";
import { getAppContext } from "@/lib/data/school";
import {
  getFinanceSummary,
  getOutstandingAccounts,
  type OutstandingAccount,
} from "@/lib/data/finance";
import { db } from "@/lib/db";
import { can, moduleEnabled, teacherScope } from "@/lib/rbac";
import { formatDate, formatDateTime, formatKES } from "@/lib/domain/format";
import { TEACHING_PERIODS, WEEKDAYS, examStatusLabel } from "@/lib/domain/defaults";
import {
  Badge,
  Card,
  EmptyState,
  MetricStrip,
  PageHeader,
  buttonStyles,
  type MetricItem,
} from "@/components/ui";

const EXAM_TONE: Record<string, "success" | "info" | "warning" | "neutral"> = {
  PUBLISHED: "success",
  OPEN: "info",
  LOCKED: "warning",
  DRAFT: "neutral",
};

export default async function DashboardPage() {
  const { user, school, term } = await getAppContext();

  const isTeacher = user.role === "TEACHER";
  const scope = isTeacher && user.staff ? teacherScope(user.staff) : { classIds: [], subjectIds: [] };
  // Teachers must never fall back to the whole school when they have no assignments.
  const classWhere = isTeacher ? { classId: { in: scope.classIds } } : {};
  const classListWhere = isTeacher ? { id: { in: scope.classIds } } : {};
  const subjectWhere = isTeacher ? { id: { in: scope.subjectIds } } : {};
  const examScopeWhere = isTeacher
    ? { marks: { some: { subjectId: { in: scope.subjectIds } } } }
    : {};

  const isFinanceEnabled =
    moduleEnabled(school.modules, "FINANCE") && can(user.role, "finance.view") && !isTeacher;
  const isExamsEnabled =
    moduleEnabled(school.modules, "EXAMS") && can(user.role, "exams.view");
  const isTimetableEnabled =
    moduleEnabled(school.modules, "TIMETABLE") && can(user.role, "timetable.view");

  const [
    activeStudents,
    staffCount,
    classesCount,
    subjectsCount,
    recentExams,
    publishedExamsCount,
    recentPayments,
    financials,
    latestTimetable,
    recentAudits,
    teacherLessons,
    classesList,
    outstandingAccounts,
  ] = await Promise.all([
    db.student.count({ where: { schoolId: school.id, status: "ACTIVE", ...classWhere } }),
    isTeacher ? 0 : db.staffMember.count({ where: { schoolId: school.id, status: "ACTIVE" } }),
    db.schoolClass.count({ where: { schoolId: school.id, ...classListWhere } }),
    db.subject.count({ where: { schoolId: school.id, ...subjectWhere } }),
    isExamsEnabled
      ? db.exam.findMany({
          where: {
            schoolId: school.id,
            ...examScopeWhere,
          },
          orderBy: { createdAt: "desc" },
          take: 5,
          include: {
            term: { select: { label: true, year: true } },
            _count: { select: { marks: true } },
          },
        })
      : Promise.resolve([]),
    isExamsEnabled
      ? db.exam.count({
          where: {
            schoolId: school.id,
            status: "PUBLISHED",
            ...examScopeWhere,
          },
        })
      : Promise.resolve(0),
    isFinanceEnabled
      ? db.payment.findMany({
          where: { schoolId: school.id },
          orderBy: { paidAt: "desc" },
          take: 5,
          include: {
            student: { select: { firstName: true, lastName: true, admNo: true } },
          },
        })
      : Promise.resolve([]),
    isFinanceEnabled
      ? getFinanceSummary(school.id, term?.id)
      : Promise.resolve(null),
    isTimetableEnabled
      ? db.timetable.findFirst({
          where: { schoolId: school.id },
          orderBy: [{ status: "asc" }, { version: "desc" }],
        })
      : Promise.resolve(null),
    can(user.role, "audit.view") && !isTeacher
      ? db.auditLog.findMany({
          where: { schoolId: school.id },
          orderBy: { at: "desc" },
          take: 5,
        })
      : Promise.resolve([]),
    isTeacher && user.staffId
      ? (() => {
          const dayIndex = (new Date().getDay() + 6) % 7;
          if (dayIndex > 4) return Promise.resolve([]);
          return db.lesson.findMany({
            where: {
              teacherId: user.staffId,
              day: dayIndex,
              timetable: {
                schoolId: school.id,
                status: "PUBLISHED",
                ...(term ? { termId: term.id } : {}),
              },
            },
            include: {
              class: { select: { name: true } },
              subject: { select: { name: true } },
              timetable: { select: { version: true } },
            },
            orderBy: { period: "asc" },
          }).then((rows) => {
            if (!rows.length) return [];
            const latest = Math.max(...rows.map((row) => row.timetable.version));
            return rows.filter((row) => row.timetable.version === latest);
          });
        })()
      : Promise.resolve([]),
    db.schoolClass.findMany({
      where: { schoolId: school.id, ...classListWhere },
      orderBy: [{ level: "asc" }, { stream: "asc" }],
      take: 8,
      include: {
        _count: { select: { students: true } },
      },
    }),
    user.role === "BURSAR" && isFinanceEnabled
      ? getOutstandingAccounts(school.id, term?.id, 5).then(
          (rows): OutstandingAccount[] => rows,
        )
      : Promise.resolve<OutstandingAccount[]>([]),
  ]);

  const metrics: MetricItem[] = (() => {
    if (user.role === "BURSAR") {
      return [
        {
          label: "Collected",
          value: formatKES(financials?.totalPaid ?? 0, { compact: true }),
          hint: financials?.totalCharged
            ? `of ${formatKES(financials.totalCharged, { compact: true })} billed`
            : undefined,
          href: "/finance",
        },
        {
          label: "Billed",
          value: formatKES(financials?.totalCharged ?? 0, { compact: true }),
          href: "/finance/structure",
        },
        {
          label: "Outstanding",
          value: formatKES(financials?.outstanding ?? 0, { compact: true }),
          tone: (financials?.outstanding ?? 0) > 0 ? "warning" : "default",
          href: "/finance",
        },
        {
          label: "Active learners",
          value: String(activeStudents),
          hint: `${classesCount} classes`,
          href: "/students",
        },
      ];
    }

    if (user.role === "PRINCIPAL") {
      return [
        {
          label: "Active learners",
          value: String(activeStudents),
          hint: `${classesCount} classes`,
          href: "/students",
        },
        {
          label: "Staff",
          value: String(staffCount),
          hint: `${subjectsCount} subjects`,
          href: "/staff",
        },
        ...(isFinanceEnabled && financials
          ? [
              {
                label: "Fees collected",
                value: formatKES(financials.totalPaid, { compact: true }),
                hint: financials.totalCharged
                  ? `of ${formatKES(financials.totalCharged, { compact: true })} billed`
                  : undefined,
                href: "/finance",
              },
              {
                label: "Outstanding",
                value: formatKES(financials.outstanding, { compact: true }),
                tone: (financials.outstanding > 0 ? "warning" : "default") as MetricItem["tone"],
                href: "/finance",
              },
            ]
          : [
              {
                label: "Exams",
                value: String(recentExams.length),
                hint: `${publishedExamsCount} published`,
                href: "/exams",
              },
              {
                label: "Timetable",
                value: latestTimetable ? `v${latestTimetable.version}` : "None",
                hint: latestTimetable
                  ? latestTimetable.status.charAt(0) + latestTimetable.status.slice(1).toLowerCase()
                  : undefined,
                href: "/timetable",
              },
            ]),
      ];
    }

    if (isTeacher) {
      const dayIndex = (new Date().getDay() + 6) % 7;
      const weekday = dayIndex <= 4 ? WEEKDAYS[dayIndex] : "Weekend";
      const timetableHref = teacherLessons[0]
        ? `/timetable/${teacherLessons[0].timetableId}`
        : "/timetable";
      return [
        {
          label: "Learners",
          value: String(activeStudents),
          hint: `${classesCount} classes`,
          href: "/students",
        },
        {
          label: "Subjects",
          value: String(subjectsCount),
        },
        {
          label: "Exams",
          value: String(recentExams.length),
          hint: `${publishedExamsCount} published`,
          href: isExamsEnabled ? "/exams" : undefined,
        },
        {
          label: "Today",
          value: String(teacherLessons.length),
          hint: weekday,
          href: isTimetableEnabled ? timetableHref : undefined,
        },
      ];
    }

    return [
      {
        label: "Learners",
        value: String(activeStudents),
        hint: `${classesCount} classes`,
        href: "/students",
      },
      {
        label: "Subjects",
        value: String(subjectsCount),
      },
      {
        label: "Exams",
        value: String(recentExams.length),
        hint: `${publishedExamsCount} published`,
        href: isExamsEnabled ? "/exams" : undefined,
      },
      {
        label: "Timetable",
        value: latestTimetable ? `v${latestTimetable.version}` : "None",
        hint: latestTimetable
          ? latestTimetable.status.charAt(0) + latestTimetable.status.slice(1).toLowerCase()
          : undefined,
        href: isTimetableEnabled ? "/timetable" : undefined,
      },
    ];
  })();

  const headerActions = (() => {
    if (user.role === "PRINCIPAL") {
      return (
        <>
          <Link href="/students/new" className={buttonStyles("secondary")}>
            <Users className="size-3.5" /> Admit learner
          </Link>
          {isFinanceEnabled ? (
            <Link href="/finance/collect" className={buttonStyles("primary")}>
              <Wallet className="size-3.5" /> Collect payment
            </Link>
          ) : isExamsEnabled && can(user.role, "exams.manage") ? (
            <Link href="/exams/new" className={buttonStyles("primary")}>
              <ClipboardCheck className="size-3.5" /> New exam
            </Link>
          ) : null}
        </>
      );
    }
    if (user.role === "BURSAR") {
      return (
        <Link href="/finance/collect" className={buttonStyles("primary")}>
          <Wallet className="size-3.5" /> Collect payment
        </Link>
      );
    }
    if (user.role === "DOS" && isExamsEnabled) {
      return (
        <Link href="/exams/new" className={buttonStyles("primary")}>
          <ClipboardCheck className="size-3.5" /> New exam
        </Link>
      );
    }
    if (isTeacher && isExamsEnabled) {
      return (
        <Link href="/exams" className={buttonStyles("primary")}>
          Enter marks <ArrowRight className="size-3.5" />
        </Link>
      );
    }
    return null;
  })();

  const dayOfWeekIndex = (new Date().getDay() + 6) % 7;
  const currentWeekday = dayOfWeekIndex <= 4 ? WEEKDAYS[dayOfWeekIndex] : null;
  const showOutstandingCard = user.role === "BURSAR" && isFinanceEnabled;
  const showClassesCard = user.role !== "BURSAR" && classesList.length > 0;
  const hasSecondaryColumn = showOutstandingCard || showClassesCard || recentAudits.length > 0;

  return (
    <>
      <PageHeader
        title="Overview"
        description={
          term
            ? `${term.label} ${term.year} · ${formatDate(term.opens)} – ${formatDate(term.closes)}`
            : "No active term"
        }
        actions={headerActions}
      />

      <MetricStrip items={metrics} className="mb-6" />

      <div className={hasSecondaryColumn ? "grid gap-6 xl:grid-cols-[1.6fr_1fr]" : "space-y-6"}>
        <div className="min-h-0 space-y-6">
          {isTeacher ? (
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                <h2 className="text-sm font-semibold text-ink">
                  {currentWeekday ? `${currentWeekday} lessons` : "Today's lessons"}
                </h2>
                {isTimetableEnabled ? (
                  <Link
                    href={teacherLessons[0] ? `/timetable/${teacherLessons[0].timetableId}` : "/timetable"}
                    className="text-xs font-medium text-muted hover:text-ink"
                  >
                    Full week
                  </Link>
                ) : null}
              </div>
              {teacherLessons.length ? (
                <div className="divide-y divide-line">
                  {teacherLessons.map((lesson) => {
                    const periodInfo = TEACHING_PERIODS[lesson.period];
                    const clash = teacherLessons.some(
                      (other) => other.id !== lesson.id && other.period === lesson.period,
                    );
                    return (
                      <div key={lesson.id} className="flex items-baseline gap-3 px-5 py-2.5">
                        <span className="tabular w-12 shrink-0 text-xs text-muted">
                          {periodInfo?.start ?? `P${lesson.period + 1}`}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-[13px] text-ink">
                          <span className="font-medium">{lesson.subject.name}</span>
                          <span className="text-muted"> · {lesson.class.name}</span>
                          {clash ? (
                            <span className="ml-2 text-xs font-medium text-danger">Clash</span>
                          ) : null}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="px-5 py-6 text-xs text-muted">No lessons scheduled today.</p>
              )}
            </Card>
          ) : null}

          {isExamsEnabled ? (
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                <h2 className="text-sm font-semibold text-ink">Recent exams</h2>
                <Link href="/exams" className="text-xs font-medium text-muted hover:text-ink">
                  View all
                </Link>
              </div>
              {recentExams.length ? (
                <div className="divide-y divide-line">
                  {recentExams.map((exam) => (
                    <Link
                      key={exam.id}
                      href={`/exams/${exam.id}`}
                      className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-canvas/60"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-ink">{exam.name}</p>
                        <p className="text-xs text-muted">
                          {exam.term ? `${exam.term.label} ${exam.term.year}` : "—"} · {exam._count.marks} marks
                        </p>
                      </div>
                      <Badge tone={EXAM_TONE[exam.status] ?? "neutral"}>
                        {examStatusLabel(exam.status)}
                      </Badge>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="p-5">
                  <EmptyState
                    icon={ClipboardCheck}
                    title="No exams yet"
                    description="Create an exam to begin recording marks."
                    action={
                      can(user.role, "exams.manage") ? (
                        <Link href="/exams/new" className={buttonStyles("primary", "sm")}>
                          New exam
                        </Link>
                      ) : undefined
                    }
                  />
                </div>
              )}
            </Card>
          ) : null}

          {isFinanceEnabled ? (
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                <h2 className="text-sm font-semibold text-ink">Recent payments</h2>
                <Link href="/finance" className="text-xs font-medium text-muted hover:text-ink">
                  View finance
                </Link>
              </div>
              {recentPayments.length ? (
                <div className="divide-y divide-line">
                  {recentPayments.map((payment) => (
                    <div key={payment.id} className="flex items-center justify-between gap-4 px-5 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-medium text-ink">
                          {payment.student.firstName} {payment.student.lastName}
                        </p>
                        <p className="text-xs text-muted">
                          {payment.receiptNo} · {payment.method} · {formatDate(payment.paidAt)}
                        </p>
                      </div>
                      <span className="tabular shrink-0 text-[13px] font-semibold text-ink">
                        {formatKES(payment.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-5">
                  <EmptyState
                    icon={Wallet}
                    title="No payments recorded"
                    description="Record fee receipts to track collections."
                    action={
                      can(user.role, "finance.manage") ? (
                        <Link href="/finance/collect" className={buttonStyles("primary", "sm")}>
                          Collect payment
                        </Link>
                      ) : undefined
                    }
                  />
                </div>
              )}
            </Card>
          ) : null}
        </div>

        {hasSecondaryColumn ? (
          <div className="min-h-0 space-y-6">
            {showOutstandingCard ? (
              <Card className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-ink">Outstanding accounts</h2>
                  <Link href="/finance" className="text-xs font-medium text-muted hover:text-ink">
                    View finance
                  </Link>
                </div>
                {outstandingAccounts.length ? (
                  <div className="divide-y divide-line">
                    {outstandingAccounts.map((account) => (
                      <Link
                        key={account.chargeId}
                        href={`/students/${account.studentId}`}
                        className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-canvas/60"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-medium text-ink">
                            {account.studentName}
                          </p>
                          <p className="truncate text-xs text-muted">
                            {account.admNo} · {account.className} · {account.termName}
                          </p>
                        </div>
                        <span className="tabular shrink-0 text-[13px] font-semibold text-amber-700 dark:text-amber-400">
                          {formatKES(account.balance)}
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="px-5 py-6 text-xs text-muted">
                    No outstanding balances for this term.
                  </p>
                )}
              </Card>
            ) : null}

            {showClassesCard ? (
              <Card className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-ink">Classes</h2>
                  <Link href="/students" className="text-xs font-medium text-muted hover:text-ink">
                    All learners
                  </Link>
                </div>
                <div className="divide-y divide-line">
                  {classesList.map((c) => (
                    <div key={c.id} className="flex items-center justify-between px-5 py-2.5 text-[13px]">
                      <span className="font-medium text-ink">{c.name}</span>
                      <span className="tabular text-xs text-muted">
                        {c._count.students} / {c.capacity}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            ) : null}

            {recentAudits.length > 0 ? (
              <Card className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                  <h2 className="text-sm font-semibold text-ink">Activity</h2>
                  <Link href="/audit" className="text-xs font-medium text-muted hover:text-ink">
                    Audit log
                  </Link>
                </div>
                <div className="divide-y divide-line">
                  {recentAudits.map((event) => (
                    <div key={event.id} className="px-5 py-2.5">
                      <p className="truncate text-[13px] text-ink">{event.summary}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {event.actorName} · {formatDateTime(event.at)}
                      </p>
                    </div>
                  ))}
                </div>
              </Card>
            ) : null}

            {!showOutstandingCard && !showClassesCard && !recentAudits.length ? (
              <Card className="p-5 text-xs text-muted">
                <CalendarDays className="mb-2 size-4" />
                No additional items to display.
              </Card>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  );
}
