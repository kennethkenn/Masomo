import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  CalendarDays,
  ClipboardCheck,
  Home,
  Phone,
  Receipt,
  Trash2,
  UserRound,
} from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, isScopedRole, requireModule, teacherScope } from "@/lib/rbac";
import { formatDate, formatKES } from "@/lib/domain/format";
import { gradeForScore } from "@/lib/domain/defaults";
import {
  STUDENT_STATUS_LABELS,
  STUDENT_STATUS_TONES,
  attendanceRate,
  type StudentStatusValue,
} from "@/lib/domain/students";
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

  const [student, paidAgg, bands, classes] = await Promise.all([
    db.student.findFirst({
      where: { id, schoolId: school.id },
      include: {
        class: true,
        charges: { include: { items: true, term: { select: { label: true, year: true } } } },
        payments: {
          orderBy: { paidAt: "desc" },
          take: 6,
          include: { term: { select: { label: true, year: true } } },
        },
        marks: {
          orderBy: { updatedAt: "desc" },
          take: 8,
          include: {
            exam: { select: { name: true, maxMarks: true } },
            subject: { select: { name: true, code: true } },
          },
        },
        _count: { select: { marks: true, charges: true, payments: true } },
      },
    }),
    db.payment.aggregate({ where: { studentId: id }, _sum: { amount: true } }),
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

  const charged = student.charges.reduce(
    (total, charge) => total + charge.items.reduce((sum, item) => sum + item.amount, 0),
    0,
  );
  const paid = paidAgg._sum.amount ?? 0;
  const balance = charged - paid;
  const paidPercent = charged > 0 ? Math.min(100, Math.round((paid / charged) * 100)) : 0;
  const rate = attendanceRate(student.attendancePresent, student.attendanceTotal);
  const statusTone = STUDENT_STATUS_TONES[student.status as StudentStatusValue];
  const hasHistory = student._count.marks + student._count.charges + student._count.payments > 0;

  return (
    <>
      <PageHeader
        eyebrow={student.admNo}
        title={`${student.firstName} ${student.lastName}`}
        description={`${student.class?.name ?? "No class assigned"} · ${
          student.boarding === "BOARDER" ? "Boarder" : "Day scholar"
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
              description="Charges raised and payments received for this learner."
              action={
                can(user.role, "finance.view") ? (
                  <Link href="/finance" className="text-xs font-semibold text-brand hover:underline">
                    Open finance
                  </Link>
                ) : null
              }
            />
            <div className="mt-4 grid grid-cols-3 gap-px overflow-hidden rounded-md border border-line bg-line">
              {[
                ["Charged", formatKES(charged)],
                ["Paid", formatKES(paid)],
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
                <span>Paid to date</span>
                <span className="tabular font-semibold text-ink">{paidPercent}%</span>
              </div>
              <ProgressBar value={paidPercent} tone={paidPercent >= 100 ? "success" : balance > 0 ? "warning" : "brand"} />
            </div>

            {student.payments.length ? (
              <ul className="mt-4 divide-y divide-line text-xs">
                {student.payments.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between gap-3 py-2.5">
                    <span className="inline-flex items-center gap-2 text-muted">
                      <Receipt className="size-3.5" />
                      <span>
                        <span className="font-mono text-xs text-ink">{payment.receiptNo}</span>
                        <span className="block text-xs text-muted">
                          {payment.term.label} {payment.term.year} · {payment.method}
                        </span>
                      </span>
                    </span>
                    <span className="tabular font-semibold text-ink">{formatKES(payment.amount)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 rounded-md bg-canvas/60 px-3 py-2.5 text-xs text-muted">
                No payments recorded yet.
              </p>
            )}
          </Card>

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
            <SectionHeading title="Attendance" description="Recorded days this term." />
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
                  This learner has marks or fee records. Change their status instead of deleting.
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
