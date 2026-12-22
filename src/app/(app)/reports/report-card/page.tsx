import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FileText, Users } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { getGradeBands, requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { isScopedRole, requireModule, teacherScope } from "@/lib/rbac";
import { gradeForScore } from "@/lib/domain/defaults";
import {
  Badge,
  Card,
  EmptyState,
  PageHeader,
  buttonStyles,
} from "@/components/ui";
import { PrintButton } from "@/components/print-button";
import { ReportFooter, ReportHeader, ReportKpis, ReportSheet } from "@/components/report-document";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) || "";
}

export default async function ReportCardPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireCapability("reports.results");
  const school = await requireSchool();
  if (!requireModule(school.modules, "REPORTS")) redirect("/forbidden");
  const params = await searchParams;
  const examId = one(params.exam);
  const isTeacher = isScopedRole(user.role);
  const scope = isTeacher ? teacherScope(user.staff) : { classIds: [], subjectIds: [] };
  const teacherHasClasses = !isTeacher || scope.classIds.length > 0;

  const [terms, classes, bands] = await Promise.all([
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
    getGradeBands(school.id),
  ]);

  const activeTerm = terms.find((t) => t.isActive);

  if (!activeTerm) {
    return (
      <div className="no-print">
        <PageHeader title="Report cards" />
        <div className="p-6">
          <EmptyState
            icon={FileText}
            title="No active term"
            description="Set an active term in Settings › Terms & sessions before generating report cards."
          />
        </div>
      </div>
    );
  }

  const termLabel = `${activeTerm.label} ${activeTerm.year}`;
  const examInclude = { term: { select: { label: true, year: true } } } as const;
  const targetExam = examId
    ? await db.exam.findFirst({
        where: { id: examId, schoolId: school.id },
        include: examInclude,
      })
    : await db.exam.findFirst({
        where: { schoolId: school.id, termId: activeTerm.id, status: "PUBLISHED" },
        orderBy: { createdAt: "desc" },
        include: examInclude,
      });
  if (examId && !targetExam) notFound();

  const termExams = await db.exam.findMany({
    where: { schoolId: school.id, termId: activeTerm.id, status: "PUBLISHED" },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, maxMarks: true },
  });
  const examOptions =
    targetExam && !termExams.some((exam) => exam.id === targetExam.id)
      ? [{ id: targetExam.id, name: targetExam.name, maxMarks: targetExam.maxMarks }, ...termExams]
      : termExams;

  const students =
    teacherHasClasses && targetExam
      ? await db.student.findMany({
          where: {
            schoolId: school.id,
            status: "ACTIVE",
            ...(isTeacher ? { classId: { in: scope.classIds } } : {}),
          },
          orderBy: [{ class: { level: "asc" } }, { lastName: "asc" }, { firstName: "asc" }],
          include: {
            class: { select: { id: true, name: true } },
            marks: {
              where: {
                examId: targetExam.id,
                ...(isTeacher ? { subjectId: { in: scope.subjectIds } } : {}),
              },
              include: {
                subject: { select: { name: true, code: true } },
              },
            },
          },
          take: 500,
        })
      : [];

  const reportData = students.map((student) => {
    const marks = [...student.marks].sort((a, b) =>
      a.subject.name.localeCompare(b.subject.name),
    );
    const validScores = marks.filter((mark) => mark.score != null && !mark.absent);
    const total = validScores.reduce((sum, mark) => sum + (mark.score ?? 0), 0);
    const mean = validScores.length ? total / validScores.length : null;
    return {
      student,
      marks,
      validCount: validScores.length,
      total,
      mean,
      classRank: null as number | null,
      classSize: 0,
    };
  });

  const rankGroups = new Map<string, typeof reportData>();
  for (const row of reportData) {
    const key = row.student.classId ?? "__unassigned__";
    const group = rankGroups.get(key) ?? [];
    group.push(row);
    rankGroups.set(key, group);
  }
  for (const group of rankGroups.values()) {
    const ranked = group.filter((row) => row.mean != null).sort((a, b) => b.mean! - a.mean!);
    ranked.forEach((row, index) => {
      row.classRank = index + 1;
      row.classSize = ranked.length;
    });
  }

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Report cards"
          description={
            targetExam
              ? `${termLabel} · ${targetExam.name}${
                  isTeacher ? " · your classes and subjects" : ""
                }`
              : isTeacher
                ? `${termLabel} · your classes and subjects`
                : termLabel
          }
          actions={
            targetExam && reportData.length > 0 ? (
              <PrintButton label="Print report cards" />
            ) : undefined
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
          <>
            {examOptions.length > 1 ? (
              <form method="get" className="mb-6 flex flex-wrap items-center gap-2">
                <select
                  name="exam"
                  aria-label="Exam"
                  className="form-select border-line text-xs"
                  defaultValue={targetExam.id}
                >
                  {examOptions.map((exam) => (
                    <option key={exam.id} value={exam.id}>
                      {exam.name}
                    </option>
                  ))}
                </select>
                <button type="submit" className={buttonStyles("secondary", "sm")}>
                  View exam
                </button>
              </form>
            ) : null}

            {reportData.length ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {reportData.map(({ student, marks, total, mean, classRank, classSize }) => (
                  <Card key={student.id} className="border-line p-4">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">
                          {student.firstName} {student.lastName}
                        </p>
                        <p className="text-xs text-muted">
                          {student.admNo} · {student.class?.name ?? "Unassigned"}
                        </p>
                      </div>
                      <Badge tone="neutral">{student.class?.name ?? "—"}</Badge>
                    </div>
                    <div className="space-y-2 text-xs">
                      {marks.length ? (
                        marks.map((mark) => {
                          const band =
                            !mark.absent && mark.score != null
                              ? gradeForScore(mark.score, bands)
                              : null;
                          return (
                            <div key={mark.id} className="flex items-center justify-between gap-3">
                              <span className="min-w-0 truncate text-muted">
                                {mark.subject.name}
                              </span>
                              <span className="flex shrink-0 items-center gap-1.5">
                                <span className="tabular font-medium text-ink">
                                  {mark.absent
                                    ? "Absent"
                                    : mark.score != null
                                      ? `${mark.score}/${targetExam.maxMarks}`
                                      : "—"}
                                </span>
                                {band ? (
                                  <span className="rounded bg-canvas px-1.5 py-0.5 text-[11px] font-semibold text-muted">
                                    {band.label}
                                  </span>
                                ) : null}
                              </span>
                            </div>
                          );
                        })
                      ) : (
                        <p className="text-xs text-muted">No marks recorded.</p>
                      )}
                    </div>
                    {mean != null ? (
                      <div className="mt-3 grid grid-cols-2 gap-3 border-t border-line pt-3">
                        <div>
                          <span className="text-xs text-muted">Mean score</span>
                          <p className="tabular text-sm font-semibold text-ink">
                            {mean.toFixed(1)}
                            <span className="ml-1 text-xs font-normal text-muted">
                              · total {total}
                            </span>
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="text-xs text-muted">Class rank</span>
                          <p className="tabular text-sm font-semibold text-ink">
                            {classRank != null ? `${classRank} of ${classSize}` : "—"}
                          </p>
                        </div>
                      </div>
                    ) : null}
                  </Card>
                ))}
              </div>
            ) : (
              <div className="p-6">
                <EmptyState
                  icon={Users}
                  title="No active learners"
                  description="Add learners to a class before generating report cards."
                />
              </div>
            )}
          </>
        )}
      </div>

      {targetExam && reportData.length > 0 ? (
        <div className="print-only">
          <div className="sheet-wrap">
            {reportData.map((row, index) => {
              const { student, marks, validCount, total, mean, classRank, classSize } = row;
              const overallBand = gradeForScore(mean, bands);
              const attendanceRate =
                student.attendanceTotal > 0
                  ? `${Math.round((student.attendancePresent / student.attendanceTotal) * 100)}%`
                  : null;
              return (
                <ReportSheet
                  key={student.id}
                  pageBreak={index < reportData.length - 1}
                >
                  <ReportHeader
                    school={school}
                    title="Learner report card"
                    subtitle={`${termLabel} · ${targetExam.name}`}
                    details={[
                      { label: "Term", value: termLabel },
                      { label: "Exam", value: targetExam.name },
                      { label: "Class", value: student.class?.name ?? "Unassigned" },
                    ]}
                  />

                  <div className="doc-learner">
                    <div>
                      <p className="doc-learner-name">
                        {student.firstName} {student.lastName}
                      </p>
                      <p className="doc-learner-meta">
                        Admission {student.admNo} · {student.class?.name ?? "Unassigned"} ·{" "}
                        {student.boarding === "BOARDER" ? "Boarder" : "Day scholar"}
                      </p>
                    </div>
                    <div>
                      <p className="doc-learner-meta">
                        Guardian: {student.guardianName || "Not recorded"}
                      </p>
                      {attendanceRate ? (
                        <p className="doc-learner-meta">Attendance: {attendanceRate}</p>
                      ) : null}
                    </div>
                  </div>

                  <h2 className="doc-section-title">Subject performance</h2>
                  {marks.length ? (
                    <table className="doc-table">
                      <thead>
                        <tr>
                          <th>Subject</th>
                          <th>Code</th>
                          <th className="num">Score</th>
                          <th>Grade</th>
                          <th>Descriptor</th>
                        </tr>
                      </thead>
                      <tbody>
                        {marks.map((mark) => {
                          const band =
                            !mark.absent && mark.score != null
                              ? gradeForScore(mark.score, bands)
                              : null;
                          return (
                            <tr key={mark.id}>
                              <td>{mark.subject.name}</td>
                              <td>{mark.subject.code}</td>
                              <td className="num">
                                {mark.absent
                                  ? "Absent"
                                  : mark.score != null
                                    ? `${mark.score} / ${targetExam.maxMarks}`
                                    : "—"}
                              </td>
                              <td>{band?.label ?? "—"}</td>
                              <td>
                                {band?.name ??
                                  (mark.absent ? "Absent" : "Not graded")}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  ) : (
                    <p className="doc-empty">No marks recorded for this exam.</p>
                  )}

                  <ReportKpis
                    items={[
                      {
                        label: "Total",
                        value: validCount ? String(total) : "—",
                        hint: validCount ? `${validCount} subjects` : undefined,
                      },
                      {
                        label: "Mean score",
                        value: mean != null ? mean.toFixed(1) : "—",
                      },
                      {
                        label: "Overall grade",
                        value: overallBand?.label ?? "—",
                        hint: overallBand?.name,
                      },
                      {
                        label: "Class rank",
                        value: classRank != null ? `${classRank} of ${classSize}` : "—",
                        hint: "By mean score",
                      },
                    ]}
                  />

                  {isTeacher ? (
                    <p className="doc-note">
                      This report includes only the subjects assigned to the class teacher.
                    </p>
                  ) : null}

                  <div className="doc-signatures">
                    <div className="doc-signature-line">Class teacher</div>
                    <div className="doc-signature-line">Principal</div>
                  </div>

                  <ReportFooter schoolName={school.name} />
                </ReportSheet>
              );
            })}
          </div>
        </div>
      ) : null}
    </>
  );
}
