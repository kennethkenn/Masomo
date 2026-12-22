import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FileText, Printer, Users } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { isScopedRole, requireModule, teacherScope } from "@/lib/rbac";
import { formatDate, formatKES } from "@/lib/domain/format";
import { Badge, Button, Card, EmptyState, PageHeader, SectionHeading, TableShell, Td, Th, buttonStyles } from "@/components/ui";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function ReportCardPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireCapability("reports.results");
  const school = await requireSchool();
  if (!requireModule(school.modules, "REPORTS")) redirect("/forbidden");
  const params = await searchParams;
  const examId = (Array.isArray(params.exam) ? params.exam[0] : params.exam) ?? "";
  const isTeacher = isScopedRole(user.role);
  const scope = isTeacher ? teacherScope(user.staff) : { classIds: [], subjectIds: [] };
  const teacherHasClasses = !isTeacher || scope.classIds.length > 0;

  const [terms, classes, students] = await Promise.all([
    db.term.findMany({
      where: { schoolId: school.id },
      orderBy: [{ year: "desc" }, { label: "asc" }],
    }),
    db.schoolClass.findMany({
      where: {
        schoolId: school.id,
        ...(isTeacher ? { id: { in: scope.classIds } } : {}),
      },
      orderBy: [{ level: "asc" }, { name: "asc" }],
    }),
    teacherHasClasses
      ? db.student.findMany({
      where: {
        schoolId: school.id,
        status: "ACTIVE",
        ...(isTeacher ? { classId: { in: scope.classIds } } : {}),
      },
      orderBy: [{ class: { level: "asc" } }, { lastName: "asc" }, { firstName: "asc" }],
      include: {
        class: { select: { id: true, name: true } },
        marks: {
          where: isTeacher ? { subjectId: { in: scope.subjectIds } } : undefined,
          include: {
            exam: { select: { id: true, name: true, maxMarks: true } },
            subject: { select: { name: true, code: true } },
          },
        },
      },
      take: 500,
    })
      : Promise.resolve([]),
  ]);

  const activeTerm = terms.find((t) => t.isActive);

  if (!activeTerm) {
    return (
      <>
        <PageHeader title="Report cards" />
        <div className="p-6">
          <EmptyState
            icon={FileText}
            title="No active term"
            description="Set an active term in Settings › Terms & sessions before generating report cards."
          />
        </div>
      </>
    );
  }

  let exam = null;
  if (examId) {
    exam = await db.exam.findFirst({ where: { id: examId, schoolId: school.id } });
    if (!exam) notFound();
  }

  const targetExam = exam ?? (await db.exam.findFirst({
    where: { schoolId: school.id, termId: activeTerm.id, status: "PUBLISHED" },
    orderBy: { createdAt: "desc" },
  }));

  return (
    <>
      <PageHeader
        title="Report cards"
        description={
          isTeacher
            ? `${activeTerm.label} ${activeTerm.year} · your classes and subjects`
            : `${activeTerm.label} ${activeTerm.year}`
        }
      />

      {!teacherHasClasses ? (
        <div className="p-6">
          <EmptyState
            icon={Users}
            title="No classes assigned"
            description="Report cards open once you are assigned to a class and subject."
          />
        </div>
      ) : !targetExam ? (
        <div className="p-6">
          <EmptyState
            icon={FileText}
            title="No published exam for this term"
            description="Publish an exam first so report cards can be generated."
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {students.map((student) => {
            const studentMarks = targetExam
              ? student.marks.filter((m) => m.examId === targetExam.id)
              : [];
            const validScores = studentMarks.filter((m) => m.score != null && !m.absent);
            const total = validScores.reduce((sum, m) => sum + (m.score ?? 0), 0);
            const mean = validScores.length ? total / validScores.length : null;
            return (
              <Card key={student.id} className="p-4 border-line">
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <p className="text-sm font-semibold text-ink">{student.firstName} {student.lastName}</p>
                    <p className="text-xs text-muted">{student.admNo} · {student.class?.name ?? "Unassigned"}</p>
                  </div>
                  <Badge tone="neutral">{student.class?.name ?? "—"}</Badge>
                </div>
                <div className="space-y-2 text-xs">
                  {studentMarks.map((mark) => (
                    <div key={mark.id} className="flex justify-between">
                      <span className="text-muted">{mark.subject.name}</span>
                      <span className="tabular font-medium text-ink">
                        {mark.absent ? "Absent" : `${mark.score ?? "—"}/${mark.exam.maxMarks}`}
                      </span>
                    </div>
                  ))}
                  {!studentMarks.length && (
                    <p className="text-xs text-muted">No marks recorded.</p>
                  )}
                </div>
                {mean != null ? (
                  <div className="mt-3 pt-3 border-t border-line">
                    <span className="text-xs text-muted">Mean score</span>
                    <p className="tabular text-sm font-semibold text-ink">{mean.toFixed(1)}</p>
                  </div>
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
