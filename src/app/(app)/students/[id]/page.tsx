import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  ClipboardCheck,
  Home,
  Phone,
  Receipt,
  RotateCcw,
  ShieldAlert,
  Trash2,
  UserRound,
} from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, isScopedRole, moduleEnabled, teacherScope } from "@/lib/rbac";
import { formatDate, formatKES } from "@/lib/domain/format";
import { gradeForScore } from "@/lib/domain/defaults";
import { reversalReference, summarizeLedger } from "@/lib/domain/ledger";
import {
  ATTENDANCE_STATUS_LABELS,
  ATTENDANCE_STATUS_TONES,
  type AttendanceStatusValue,
} from "@/lib/domain/attendance";
import {
  STUDENT_STATUS_LABELS,
  STUDENT_STATUS_TONES,
  attendanceRate,
  type StudentStatusValue,
} from "@/lib/domain/students";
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
  PageHeader,
  ProgressBar,
  SectionHeading,
} from "@/components/ui";
import { changeStudentStatus, deleteStudent } from "../actions";
import { StudentForm } from "../student-form";
import { RefundForm } from "@/app/(app)/finance/refund-form";
import { RemoveChargeForm } from "@/app/(app)/finance/remove-charge-form";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function noticeFor(params: Record<string, string | string[] | undefined>) {
  const value = (key: string) => {
    const entry = params[key];
    return Array.isArray(entry) ? entry[0] : entry;
  };
  if (value("error")) return { tone: "danger" as const, message: value("error")! };
  if (value("admitted")) return { tone: "success" as const, message: "Learner admitted." };
  if (value("updated")) return { tone: "success" as const, message: "Learner details updated." };
  if (value("status")) return { tone: "success" as const, message: "Learner status updated." };
  if (value("refunded")) return { tone: "success" as const, message: "Reimbursement posted to the learner ledger." };
  if (value("removed")) return { tone: "success" as const, message: "Charge removed and reversal posted." };
  return null;
}

export default async function StudentProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  const user = await requireCapability("students.view");
  const school = await requireSchool();
  const { id } = await params;
  const query = await searchParams;
  const notice = noticeFor(query);
  const canManage = can(user.role, "students.manage");
  const canViewFinance =
    can(user.role, "finance.view") && moduleEnabled(school.modules, "FINANCE");
  const canManageFinance =
    can(user.role, "finance.manage") && moduleEnabled(school.modules, "FINANCE");
  const canViewAttendance = can(user.role, "attendance.view");
  const canViewDiscipline =
    can(user.role, "discipline.view") && moduleEnabled(school.modules, "DISCIPLINE");
  const canPrintFeeStatement =
    canViewFinance && moduleEnabled(school.modules, "REPORTS");

  const [student, bands, classes] = await Promise.all([
    db.student.findFirst({
      where: { id, schoolId: school.id },
      include: {
        class: true,
        ledgerEntries: {
          orderBy: { createdAt: "desc" },
          include: {
            term: { select: { id: true, label: true, year: true } },
            payment: {
              select: {
                amount: true,
                ledgerEntries: { where: { type: "REFUND" }, select: { amount: true } },
              },
            },
            charge: {
              select: {
                ledgerEntries: { where: { type: "REVERSAL" }, select: { id: true, reference: true } },
              },
            },
          },
        },
        attendances: {
          orderBy: { date: "desc" },
          take: 5,
          select: { id: true, date: true, status: true },
        },
        disciplineRecords: {
          orderBy: [{ status: "asc" }, { incidentDate: "desc" }],
          take: 6,
          include: { reportedBy: { select: { name: true } } },
        },
        marks: {
          orderBy: { updatedAt: "desc" },
          take: 8,
          include: {
            exam: { select: { name: true, maxMarks: true } },
            subject: { select: { name: true, code: true } },
          },
        },
        _count: {
          select: {
            marks: true,
            charges: true,
            payments: true,
            ledgerEntries: true,
            attendances: true,
            disciplineRecords: true,
          },
        },
      },
    }),
    db.gradeBand.findMany({ where: { schoolId: school.id }, orderBy: { sortOrder: "asc" } }),
    db.schoolClass.findMany({
      where: { schoolId: school.id },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  if (!student) notFound();

  if (isScopedRole(user.role)) {
    const scope = teacherScope(user.staff);
    if (!student.classId || !scope.classIds.includes(student.classId)) {
      notFound();
    }
  }

  const ledgerTotals = summarizeLedger(student.ledgerEntries);
  const charged = ledgerTotals.charged;
  const paid = ledgerTotals.netPaid;
  const refunded = ledgerTotals.refunded;
  const balance = ledgerTotals.balance;
  const paidPercent = charged > 0 ? Math.min(100, Math.max(0, Math.round((paid / charged) * 100))) : 0;
  const rate = attendanceRate(student.attendancePresent, student.attendanceTotal);
  const statusTone = STUDENT_STATUS_TONES[student.status as StudentStatusValue];
  const hasHistory =
    student._count.marks +
    student._count.charges +
    student._count.payments +
    student._count.ledgerEntries +
    student._count.attendances +
    student._count.disciplineRecords >
    0;
  const recentLedger = student.ledgerEntries.slice(0, 8);

  return (
    <>
      <PageHeader
        eyebrow={student.admNo}
        title={`${student.firstName} ${student.lastName}`}
        description={`${student.class?.name ?? "No class assigned"} · ${student.boarding === "BOARDER" ? "Boarder" : "Day scholar"
          } · Admitted ${formatDate(student.createdAt)}`}
        meta={
          <>
            <Badge tone={statusTone}>{STUDENT_STATUS_LABELS[student.status as StudentStatusValue]}</Badge>
            {student.upi ? <Badge tone="neutral">UPI {student.upi}</Badge> : null}
          </>
        }
        actions={
          canManage ? (
            <a href="#edit" className="inline-flex items-center gap-2 rounded-md border border-line bg-[var(--color-surface)] px-4 py-2 text-sm font-semibold text-ink hover:bg-canvas">
              Edit details
            </a>
          ) : null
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
            <SectionHeading title="Learner details" description="Identity and placement." />
            <dl className="mt-4 grid gap-x-6 gap-y-4 text-xs sm:grid-cols-2">
              {[
                ["Admission number", student.admNo],
                ["UPI", student.upi || "—"],
                ["Gender", student.gender === "FEMALE" ? "Female" : "Male"],
                ["Boarding", student.boarding === "BOARDER" ? "Boarder" : "Day scholar"],
                ["Class", student.class?.name ?? "Unassigned"],
                ["Admitted", formatDate(student.createdAt)],
                ["Guardian", student.guardianName || "—"],
                ["Relationship", student.relation || "Guardian"],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs font-bold uppercase text-muted">
                    {label}
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-ink">{value}</dd>
                </div>
              ))}
            </dl>

            {canManage ? (
              <details id="edit" className="mt-6 rounded-md border border-line bg-canvas/40 p-4">
                <summary className="cursor-pointer text-xs font-semibold text-brand">
                  Edit learner details
                </summary>
                <div className="mt-4">
                  <StudentForm
                    mode="edit"
                    classes={classes}
                    student={{
                      id: student.id,
                      admNo: student.admNo,
                      firstName: student.firstName,
                      lastName: student.lastName,
                      gender: student.gender,
                      classId: student.classId,
                      upi: student.upi,
                      guardianName: student.guardianName,
                      guardianPhone: student.guardianPhone,
                      relation: student.relation,
                      boarding: student.boarding,
                    }}
                  />
                </div>
              </details>
            ) : null}
          </Card>

          <Card className="p-6">
            <SectionHeading
              title="Fees"
              description="Ledger charges, payments and reimbursements for this learner."
              action={
                canViewFinance || canManageFinance ? (
                  <div className="flex flex-wrap items-center gap-3">
                    {canPrintFeeStatement ? (
                      <Link
                        href={`/reports/fee-statement?student=${student.id}&term=all`}
                        className="text-xs font-semibold text-brand hover:underline"
                      >
                        Print statement
                      </Link>
                    ) : null}
                    {canManageFinance ? (
                      <Link
                        href={`/finance/bill?student=${student.id}`}
                        className="text-xs font-semibold text-brand hover:underline"
                      >
                        Bill learner
                      </Link>
                    ) : null}
                    {canViewFinance ? (
                      <Link
                        href="/finance"
                        className="text-xs font-semibold text-brand hover:underline"
                      >
                        Open finance
                      </Link>
                    ) : null}
                  </div>
                ) : null
              }
            />
            <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line sm:grid-cols-4">
              {[
                ["Charged", formatKES(charged)],
                ["Paid (net)", formatKES(paid)],
                ["Refunded", formatKES(refunded)],
                ["Balance", formatKES(balance)],
              ].map(([label, value]) => (
                <div key={label} className="bg-[var(--color-surface)] p-3.5">
                  <p className="text-xs font-bold uppercase text-muted">
                    {label}
                  </p>
                  <p className="tabular mt-1 text-sm font-semibold text-ink">{value}</p>
                </div>
              ))}
            </div>
            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-xs text-muted">
                <span>Paid to date (net of refunds)</span>
                <span className="tabular font-semibold text-ink">{paidPercent}%</span>
              </div>
              <ProgressBar value={paidPercent} tone={paidPercent >= 100 ? "success" : balance > 0 ? "warning" : "brand"} />
            </div>

            {recentLedger.length ? (
              <ul className="mt-4 divide-y divide-line text-xs">
                {recentLedger.map((entry) => (
                  <li key={entry.id} className="grid grid-cols-[minmax(0,1fr)_7rem_7.5rem] items-center gap-3 py-2.5">
                    <span className="inline-flex min-w-0 items-center gap-2 text-muted">
                      {entry.type === "REFUND" || entry.type === "REVERSAL" ? (
                        <RotateCcw className="size-3.5 shrink-0" />
                      ) : (
                        <Receipt className="size-3.5 shrink-0" />
                      )}
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-medium text-ink">
                          {entry.description ||
                            (entry.type === "CHARGE"
                              ? "Fee charge"
                              : entry.type === "PAYMENT"
                                ? "Fee payment"
                                : entry.type === "REVERSAL"
                                  ? "Charge reversal"
                                  : "Refund")}
                        </span>
                        <span className="block text-xs text-muted">
                          {entry.term.label} {entry.term.year} · {formatDate(entry.createdAt)}
                          {entry.receiptNo ? ` · ${entry.receiptNo}` : ""}
                          {entry.type === "CHARGE"
                            ? " · Charge"
                            : entry.type === "REFUND"
                              ? " · Refund"
                              : entry.type === "REVERSAL"
                                ? " · Reversal"
                                : " · Payment"}
                        </span>
                      </span>
                    </span>
                    <span
                      className={`tabular w-28 shrink-0 text-right font-semibold ${entry.type === "PAYMENT"
                          ? "text-success"
                          : entry.type === "REFUND" || entry.type === "REVERSAL"
                            ? "text-amber-700 dark:text-amber-400"
                            : "text-ink"
                        }`}
                    >
                      {formatKES(entry.amount)}
                    </span>
                    {canManageFinance ? (
                      <span className="flex w-[7.5rem] shrink-0 justify-end">
                        {entry.type === "CHARGE" && entry.chargeId && entry.charge && !entry.charge.ledgerEntries.some((reversal) => reversal.reference === reversalReference(entry.id, entry.createdAt)) ? (
                          <RemoveChargeForm
                            ledgerEntryId={entry.id}
                            amount={entry.amount}
                            termLabel={`${entry.term.label} ${entry.term.year}`}
                            returnStudent={student.id}
                          />
                        ) : entry.type === "PAYMENT" && entry.paymentId && entry.payment ? (
                          <RefundForm
                            paymentId={entry.paymentId}
                            receiptNo={entry.receiptNo || "Receipt"}
                            refundable={Math.max(
                              0,
                              entry.payment.amount -
                              entry.payment.ledgerEntries.reduce(
                                (sum, refund) => sum + refund.amount,
                                0,
                              ),
                            )}
                            returnTerm={entry.term.id}
                            returnStudent={student.id}
                          />
                        ) : null}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 rounded-md bg-canvas/60 px-3 py-2.5 text-xs text-muted">
                No fee ledger entries recorded yet.
              </p>
            )}
          </Card>

          {canViewDiscipline ? (
            <Card className="p-6">
              <SectionHeading
                title="Discipline"
                description="Conduct incidents, severity and follow-up actions."
                action={
                  <Link
                    href={student.classId ? `/discipline?classId=${student.classId}` : "/discipline"}
                    className="text-xs font-semibold text-brand hover:underline"
                  >
                    Open discipline
                  </Link>
                }
              />
              {student.disciplineRecords.length ? (
                <ul className="mt-4 divide-y divide-line">
                  {student.disciplineRecords.map((record) => {
                    const severity = record.severity as DisciplineSeverityValue;
                    const status = record.status as DisciplineStatusValue;
                    return (
                      <li key={record.id} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone={DISCIPLINE_SEVERITY_TONES[severity]}>
                                {DISCIPLINE_SEVERITY_LABELS[severity]}
                              </Badge>
                              <Badge tone={DISCIPLINE_STATUS_TONES[status]}>
                                {DISCIPLINE_STATUS_LABELS[status]}
                              </Badge>
                            </div>
                            <p className="mt-1 text-sm font-medium text-ink">{record.category}</p>
                            <p className="mt-1 whitespace-pre-line text-xs text-muted">
                              {record.description}
                            </p>
                            {record.actionTaken ? (
                              <p className="mt-1 whitespace-pre-line text-xs text-muted">
                                <span className="font-semibold text-ink">Action:</span>{" "}
                                {record.actionTaken}
                              </p>
                            ) : null}
                          </div>
                          <span className="shrink-0 whitespace-nowrap text-xs text-muted">
                            {formatDate(record.incidentDate)}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-muted">
                          {record.reportedBy ? `Reported by ${record.reportedBy.name}` : "Reported by staff"}
                          {record.resolvedAt ? ` · Resolved ${formatDate(record.resolvedAt)}` : ""}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <div className="mt-4">
                  <EmptyState
                    icon={ShieldAlert}
                    title="No discipline records"
                    description="Conduct incidents and actions taken will appear here when logged."
                  />
                </div>
              )}
            </Card>
          ) : null}

          <Card className="p-6">
            <SectionHeading
              title="Recent marks"
              description="The latest assessment results recorded for this learner."
            />
            {student.marks.length ? (
              <ul className="mt-4 divide-y divide-line text-xs">
                {student.marks.map((mark) => {
                  const grade = gradeForScore(mark.score, bands);
                  return (
                    <li key={mark.id} className="flex items-center justify-between gap-3 py-2.5">
                      <span className="min-w-0">
                        <span className="block font-medium text-ink">{mark.subject.name}</span>
                        <span className="block text-xs text-muted">{mark.exam.name}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="tabular text-sm font-semibold text-ink">
                          {mark.absent ? "Absent" : `${mark.score ?? "—"}/${mark.exam.maxMarks}`}
                        </span>
                        {grade ? (
                          <span
                            className="rounded-full px-2 py-0.5 text-xs font-bold"
                            style={{ background: grade.color, color: "#101828" }}
                          >
                            {grade.label}
                          </span>
                        ) : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="mt-4">
                <EmptyState
                  icon={ClipboardCheck}
                  title="No marks yet"
                  description="Marks appear here once exams are opened and teachers capture results."
                />
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-6">
            <SectionHeading title="Status" description="Lifecycle of this learner record." />
            <div className="mt-4 flex items-center justify-between rounded-md border border-line bg-canvas/60 px-3 py-2.5 text-xs">
              <span className="text-muted">Current status</span>
              <Badge tone={statusTone}>{STUDENT_STATUS_LABELS[student.status as StudentStatusValue]}</Badge>
            </div>

            {canManage ? (
              <div className="mt-4 space-y-2">
                {student.status !== "ACTIVE" ? (
                  <form action={changeStudentStatus}>
                    <input type="hidden" name="id" value={student.id} />
                    <input type="hidden" name="status" value="ACTIVE" />
                    <Button type="submit" className="w-full">
                      Restore to active
                    </Button>
                  </form>
                ) : null}
                <details className="rounded-md border border-line bg-canvas/40 px-3 py-2.5">
                  <summary className="cursor-pointer text-xs font-semibold text-muted">
                    Change status
                  </summary>
                  <div className="mt-3 grid gap-2">
                    {(["TRANSFERRED", "WITHDRAWN", "GRADUATED"] as const)
                      .filter((status) => status !== student.status)
                      .map((status) => (
                        <form key={status} action={changeStudentStatus}>
                          <input type="hidden" name="id" value={student.id} />
                          <input type="hidden" name="status" value={status} />
                          <Button type="submit" variant="secondary" size="sm" className="w-full">
                            Mark as {STUDENT_STATUS_LABELS[status].toLowerCase()}
                          </Button>
                        </form>
                      ))}
                  </div>
                </details>
                <p className="text-xs leading-5 text-muted">
                  Status changes keep marks and fee history intact.
                </p>
              </div>
            ) : null}
          </Card>

          <Card className="p-6">
            <SectionHeading
              title="Attendance"
              description="Recorded school days."
              action={
                canViewAttendance && student.classId ? (
                  <Link
                    href={`/attendance?classId=${student.classId}`}
                    className="text-xs font-semibold text-brand hover:underline"
                  >
                    Open register
                  </Link>
                ) : null
              }
            />
            <div className="mt-4 flex items-end justify-between">
              <div>
                <p className="tabular text-3xl font-semibold">{rate === null ? "—" : `${rate}%`}</p>
                <p className="text-xs text-muted">
                  {student.attendancePresent} of {student.attendanceTotal} days
                </p>
              </div>
              <CalendarDays className="size-5 text-muted" />
            </div>
            <ProgressBar value={rate ?? 0} tone={rate !== null && rate < 80 ? "warning" : "success"} className="mt-4" />
            {student.attendances.length ? (
              <ul className="mt-4 divide-y divide-line text-xs">
                {student.attendances.map((record) => {
                  const status = record.status as AttendanceStatusValue;
                  return (
                    <li key={record.id} className="flex items-center justify-between gap-3 py-1.5">
                      <span className="text-muted">{formatDate(record.date)}</span>
                      <Badge tone={ATTENDANCE_STATUS_TONES[status]}>
                        {ATTENDANCE_STATUS_LABELS[status]}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mt-4 text-xs text-muted">No attendance recorded yet.</p>
            )}
          </Card>

          <Card className="p-6">
            <SectionHeading title="Guardian" description="Primary contact for this learner." />
            <div className="mt-4 space-y-3 text-xs">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-full bg-canvas text-muted">
                  <UserRound className="size-4" />
                </span>
                <div>
                  <p className="font-semibold text-ink">{student.guardianName || "Not recorded"}</p>
                  <p className="text-xs text-muted">{student.relation || "Guardian"}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 text-muted">
                <Phone className="size-3.5" /> {student.guardianPhone || "No phone number"}
              </div>
              <div className="flex items-center gap-2 text-muted">
                <Home className="size-3.5" /> {student.boarding === "BOARDER" ? "Boarder" : "Day scholar"}
              </div>
            </div>
          </Card>

          {canManage ? (
            <Card className="border-[var(--bs-danger-border-subtle)] p-6">
              <SectionHeading title="Delete record" description="Only for learners with no history." />
              {hasHistory ? (
                <p className="mt-3 rounded-md bg-[var(--bs-warning-bg-subtle)] px-3 py-2.5 text-xs leading-5 text-[var(--bs-warning-text-emphasis)]">
                  This learner has marks, fee or attendance records. Change their status instead of
                  deleting.
                </p>
              ) : (
                <details className="mt-3 rounded-md border border-line bg-canvas/60 px-3 py-2.5">
                  <summary className="cursor-pointer text-xs font-semibold text-danger">
                    I understand — show delete button
                  </summary>
                  <form action={deleteStudent} className="mt-3">
                    <input type="hidden" name="id" value={student.id} />
                    <Button type="submit" variant="danger" size="sm" className="w-full">
                      <Trash2 className="size-3.5" /> Delete {student.firstName} {student.lastName}
                    </Button>
                  </form>
                </details>
              )}
            </Card>
          ) : null}
        </div>
      </div>
    </>
  );
}
