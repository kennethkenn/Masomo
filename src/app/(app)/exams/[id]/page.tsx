import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  CalendarDays,
  ClipboardCheck,
  FileCheck,
  Lock,
  Save,
  Unlock,
  type LucideIcon,
} from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { can, isScopedRole, requireModule, teacherScope } from "@/lib/rbac";
import { examStatusLabel } from "@/lib/domain/defaults";
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  PageHeader,
  SectionHeading,
  TableShell,
  Td,
  Th,
  buttonStyles,
} from "@/components/ui";
import { enterMarksAction, updateExamStatus } from "./actions";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const STATUS_TONES: Record<string, "success" | "warning" | "neutral" | "info"> = {
  DRAFT: "neutral",
  OPEN: "info",
  LOCKED: "warning",
  PUBLISHED: "success",
};

function statusIcon(status: string): LucideIcon {
  switch (status) {
    case "PUBLISHED":
      return FileCheck;
    case "OPEN":
      return ClipboardCheck;
    case "LOCKED":
      return Save;
    default:
      return CalendarDays;
  }
}

export default async function ExamDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: SearchParams;
}) {
  const user = await requireCapability("exams.view");
  const school = await requireSchool();
  if (!requireModule(school.modules, "EXAMS")) redirect("/forbidden");
  const { id } = await params;
  const query = await searchParams;
  const notice = noticeFor(query);
  const canEnter = can(user.role, "marks.enter");
  const canManage = can(user.role, "exams.manage");
  const error = Array.isArray(query.error) ? query.error[0] : query.error;
  const scope = isScopedRole(user.role) ? teacherScope(user.staff) : { classIds: [], subjectIds: [] };

  const [exam, students, subjects, existingMarks] = await Promise.all([
    db.exam.findFirst({
      where: { id, schoolId: school.id },
      include: { term: { select: { id: true, label: true, year: true } } },
    }),
    db.student.findMany({
      where: {
        schoolId: school.id,
        status: "ACTIVE",
        ...(isScopedRole(user.role) && scope.classIds.length
          ? { classId: { in: scope.classIds } }
          : {}),
      },
      orderBy: [{ class: { level: "asc" } }, { lastName: "asc" }, { firstName: "asc" }],
      include: { class: { select: { id: true, name: true } } },
    }),
    db.subject.findMany({
      where: {
        schoolId: school.id,
        ...(isScopedRole(user.role) && scope.subjectIds.length
          ? { id: { in: scope.subjectIds } }
          : {}),
      },
      orderBy: [{ name: "asc" }],
    }),
    db.mark.findMany({
      where: {
        examId: id,
        ...(isScopedRole(user.role) && scope.classIds.length
          ? { student: { classId: { in: scope.classIds } } }
          : {}),
        ...(isScopedRole(user.role) && scope.subjectIds.length
          ? { subjectId: { in: scope.subjectIds } }
          : {}),
      },
      include: { student: { select: { id: true } } },
    }),
  ]);

  if (!exam) notFound();

  const StatusIcon = statusIcon(exam.status);
  const isOpen = exam.status === "OPEN";
  const canEditMarks = canEnter && isOpen;

  const marksByStudent = new Map<string, any[]>();
  existingMarks.forEach((m) => {
    const arr = marksByStudent.get(m.studentId) ?? [];
    arr.push(m);
    marksByStudent.set(m.studentId, arr);
  });

  return (
    <>
      <PageHeader
        title={exam.name}
        description={`${exam.term ? `${exam.term.label} ${exam.term.year}` : "-"} · Max ${exam.maxMarks}`}
        meta={
          <Badge tone={STATUS_TONES[exam.status] ?? "neutral"}>
            {examStatusLabel(exam.status)}
          </Badge>
        }
        actions={
          <>
            {exam.status === "PUBLISHED" ? (
              <Link href={`/reports/report-card?exam=${id}`} className={buttonStyles("primary")}>
                <FileCheck className="size-3.5" /> Report cards
              </Link>
            ) : null}
            {canManage && exam.status === "DRAFT" ? (
              <form action={updateExamStatus}>
                <input type="hidden" name="examId" value={exam.id} />
                <input type="hidden" name="status" value="OPEN" />
                <Button type="submit" variant="primary">
                  <ClipboardCheck className="size-3.5" /> Open exam
                </Button>
              </form>
            ) : null}
            {canManage && exam.status === "OPEN" ? (
              <form action={updateExamStatus}>
                <input type="hidden" name="examId" value={exam.id} />
                <input type="hidden" name="status" value="LOCKED" />
                <Button type="submit" variant="secondary">
                  <Lock className="size-3.5" /> Close exam
                </Button>
              </form>
            ) : null}
            {canManage && exam.status === "LOCKED" ? (
              <>
                <form action={updateExamStatus}>
                  <input type="hidden" name="examId" value={exam.id} />
                  <input type="hidden" name="status" value="OPEN" />
                  <Button type="submit" variant="secondary">
                    <Unlock className="size-3.5" /> Reopen
                  </Button>
                </form>
                <form action={updateExamStatus}>
                  <input type="hidden" name="examId" value={exam.id} />
                  <input type="hidden" name="status" value="PUBLISHED" />
                  <Button type="submit" variant="primary">
                    <FileCheck className="size-3.5" /> Publish results
                  </Button>
                </form>
              </>
            ) : null}
            {canManage && exam.status === "PUBLISHED" ? (
              <details className="relative">
                <summary className={buttonStyles("secondary")}>Manage</summary>
                <div className="absolute right-0 top-full z-30 mt-1 w-56 rounded-md border border-line bg-[var(--color-surface)] p-2 shadow-lg">
                  <form action={updateExamStatus}>
                    <input type="hidden" name="examId" value={exam.id} />
                    <input type="hidden" name="status" value="LOCKED" />
                    <Button type="submit" variant="secondary" size="sm" className="w-full">
                      <Lock className="size-3.5" /> Revert to closed
                    </Button>
                  </form>
                </div>
              </details>
            ) : null}
          </>
        }
      />

      {notice ? (
        <div className="mb-4">
          <Alert tone={notice.tone}>{notice.message}</Alert>
        </div>
      ) : null}
      {error ? (
        <div className="mb-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}

      {exam.status === "DRAFT" ? (
        <div className="mb-4">
          <Alert tone="info">
            This exam is still a draft. Open it when you are ready for teachers to enter marks.
            {canManage ? " Use the Open exam button above." : ""}
          </Alert>
        </div>
      ) : null}
      {exam.status === "LOCKED" ? (
        <div className="mb-4">
          <Alert tone="warning">
            This exam is closed. Marks are locked against changes until the exam is reopened.
          </Alert>
        </div>
      ) : null}
      {exam.status === "PUBLISHED" ? (
        <div className="mb-4">
          <Alert tone="success">
            Results are published and report cards are available. Marks stay locked; revert to closed
            first if corrections are needed.
          </Alert>
        </div>
      ) : null}

      {students.length === 0 || subjects.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={ClipboardCheck}
            title="Nothing to mark yet"
            description={
              students.length === 0
                ? "Admit learners first so they can be assessed."
                : "Add subjects first so marks can be captured."
            }
            action={
              students.length === 0 ? (
                <Link href="/students/new" className={buttonStyles("primary", "sm")}>
                  <CalendarDays className="size-3.5" /> Admit learner
                </Link>
              ) : (
                <Link href="/settings/academic" className={buttonStyles("primary", "sm")}>
                  <CalendarDays className="size-3.5" /> Add subjects
                </Link>
              )
            }
          />
        </div>
      ) : (

        <Card className="p-0">
          <div className="overflow-x-auto">
            <TableShell>
              <table className="table table-hover mb-0 text-left text-sm">
                <thead>
                  <tr>
                    <Th className="min-w-[200px]">Learner</Th>
                    <Th className="min-w-[100px]">Class</Th>
                    {subjects.map((sub) => (
                      <Th key={sub.id} className="min-w-[90px] text-right">
                        <span className="text-xs font-bold uppercase text-muted block">
                          {sub.code}
                        </span>
                        <span className="text-xs text-ink truncate max-w-[80px] block">{sub.name}</span>
                      </Th>
                    ))}
                    <Th className="min-w-[90px] text-right">Total</Th>
                    <Th className="min-w-[90px] text-right">Mean</Th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student) => {
                    const studentMarks = subjects.map((sub) => {
                      const arr = marksByStudent.get(student.id);
                      return arr ? arr.find((m: any) => m.subjectId === sub.id) : undefined;
                    });
                    const validScores = studentMarks.filter((m) => m && m.score != null && !m.absent).map((m) => m!.score as number);
                    const total = validScores.reduce((a, b) => a + b, 0);
                    const mean = validScores.length ? total / validScores.length : null;
                    return (
                      <tr key={student.id} className="group hover:bg-canvas/50">
                        <Td>
                          <Link href={`/students/${student.id}`} className="block">
                            <span className="block text-sm font-semibold text-ink group-hover:text-brand">
                              {student.firstName} {student.lastName}
                            </span>
                            <span className="block text-xs text-muted">{student.admNo}</span>
                          </Link>
                        </Td>
                        <Td>
                          <span className="text-xs text-muted">{student.class ? student.class.name : "Unassigned"}</span>
                        </Td>
                        {subjects.map((sub) => {
                          const mark = studentMarks.find((m) => m?.subjectId === sub.id);
                          return (
                            <Td key={sub.id} className="text-right">
                              <form action={enterMarksAction} className="inline-flex items-center gap-1">
                                <input type="hidden" name="examId" value={exam.id} />
                                <input type="hidden" name="studentId" value={student.id} />
                                <input type="hidden" name="subjectId" value={sub.id} />
                                <Input
                                  name="score"
                                  type="number"
                                  min="0"
                                  max={exam.maxMarks}
                                  defaultValue={mark?.score != null ? String(mark.score) : ""}
                                  className="h-7 w-16 text-xs text-right border-b border-line focus:border-brand p-0 pl-1"
                                  disabled={!canEditMarks}
                                />
                                <Button
                                  type="submit"
                                  variant="ghost"
                                  size="sm"
                                  disabled={!canEditMarks}
                                  className="ml-1 size-6 p-0"
                                >
                                  <Save className="size-3" />
                                </Button>
                              </form>
                            </Td>
                          );
                        })}
                        <Td className="text-right tabular">
                          {validScores.length ? <span className="text-xs text-ink">{total}</span> : <span className="text-xs text-muted">-</span>}
                        </Td>
                        <Td className="text-right tabular">
                          {mean != null ? <span className="text-xs text-ink">{mean.toFixed(1)}</span> : <span className="text-xs text-muted">-</span>}
                        </Td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TableShell>
          </div>
          {canEnter ? (
            <div className="mt-4 flex items-center gap-2 text-xs text-muted">
              <Save className="size-3.5" />
              {isOpen
                ? "Scores save individually when you submit each field."
                : "Marks are locked because this exam is not open."}
            </div>
          ) : null}
        </Card>

      )}
    </>
  );
}

function noticeFor(params: Record<string, string | string[] | undefined>) {
  const value = (key: string) => {
    const entry = params[key];
    return Array.isArray(entry) ? entry[0] : entry;
  };
  if (value("error")) return { tone: "danger" as const, message: value("error")! };
  if (value("saved")) return { tone: "success" as const, message: "Marks saved." };
  if (value("status") === "open") {
    return { tone: "success" as const, message: "Exam opened. Teachers can enter marks now." };
  }
  if (value("status") === "locked") {
    return { tone: "warning" as const, message: "Exam closed. Marks are now locked." };
  }
  if (value("status") === "published") {
    return { tone: "success" as const, message: "Results published. Report cards are available." };
  }
  return null;
}
