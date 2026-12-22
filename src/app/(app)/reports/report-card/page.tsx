import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FileText, Users } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { getGradeBands, requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { isScopedRole, requireModule } from "@/lib/rbac";
import { gradeForScore } from "@/lib/domain/defaults";
import { formatDate } from "@/lib/domain/format";
import {
  Alert,
  Badge,
  Card,
  EmptyState,
  PageHeader,
  TableShell,
  Td,
  Th,
  buttonStyles,
} from "@/components/ui";
import { PrintButton } from "@/components/print-button";
import { ReportFooter, ReportHeader, ReportKpis, ReportSheet } from "@/components/report-document";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) || "";
}

type Mode = "class-teacher" | "subject-teacher" | "school" | "none";

interface MarkRow {
  id: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  score: number | null;
  absent: boolean;
  band: { label: string; name: string } | null;
}

function buildMarks(marks: any[], bands: any[]): MarkRow[] {
  return marks.map((mark) => {
    const band =
      !mark.absent && mark.score != null ? gradeForScore(mark.score, bands) : null;
    return {
      id: mark.id,
      subjectId: mark.subjectId,
      subjectName: mark.subject.name,
      subjectCode: mark.subject.code,
      score: mark.score,
      absent: mark.absent,
      band,
    };
  });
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
  const printAll = one(params.scope) === "all";
  const selectedClassId = one(params.class);
  const selectedSubjectId = one(params.subject);
  const isTeacher = isScopedRole(user.role);
  const staffId = user.staff?.id ?? "";

  const [terms, classes, bands, allocations, classTeacherClasses] =
    await Promise.all([
      db.term.findMany({
        where: { schoolId: school.id },
        orderBy: [{ year: "desc" }, { label: "asc" }],
      }),
      db.schoolClass.findMany({
        where: { schoolId: school.id },
        orderBy: [{ level: "asc" }, { name: "asc" }],
      }),
      getGradeBands(school.id),
      isTeacher ? db.allocation.findMany({
        where: { teacherId: staffId },
        include: { class: true, subject: true },
      }) : [],
      isTeacher ? db.schoolClass.findMany({
        where: { schoolId: school.id, classTeacherId: staffId },
      }) : [],
    ]);

  const isClassTeacher = classTeacherClasses.length > 0;
  const isSubjectTeacher = allocations.length > 0;

  let mode: Mode;
  if (!isTeacher) {
    mode = "school";
  } else if (isClassTeacher) {
    mode = "class-teacher";
  } else if (isSubjectTeacher) {
    mode = "subject-teacher";
  } else {
    mode = "none";
  }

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

  // ---------------- Class-teacher / school: one sheet per student, all subjects ----------------
  const reportClasses = mode === "class-teacher" ? classTeacherClasses : classes;
  const students =
    targetExam && reportClasses.length > 0
      ? await db.student.findMany({
          where: {
            schoolId: school.id,
            status: "ACTIVE",
            classId: { in: reportClasses.map((c) => c.id) },
          },
          orderBy: [{ class: { level: "asc" } }, { lastName: "asc" }, { firstName: "asc" }],
          include: {
            class: { select: { id: true, name: true } },
            marks: {
              where: { examId: targetExam.id },
              include: { subject: { select: { name: true, code: true } } },
            },
          },
          take: 500,
        })
      : [];

  const studentRows = students.map((student) => {
    const marks = buildMarks(student.marks, bands);
    const validScores = marks.filter((m) => m.score != null && !m.absent);
    const total = validScores.reduce((sum, m) => sum + (m.score ?? 0), 0);
    const mean = validScores.length ? total / validScores.length : null;
    return { student, marks, validCount: validScores.length, total, mean };
  });

  const rankGroups = new Map<string, { mean: number | null }[]>();
  for (const row of studentRows) {
    const key = row.student.classId ?? "__unassigned__";
    const group = rankGroups.get(key) ?? [];
    group.push({ mean: row.mean });
    rankGroups.set(key, group);
  }
  const rankedReport = studentRows.map((row) => {
    const group = rankGroups.get(row.student.classId ?? "__unassigned__") ?? [];
    const ranked = group.filter((r) => r.mean != null).sort((a, b) => b.mean! - a.mean!);
    return {
      ...row,
      classRank: row.mean != null ? ranked.indexOf({ mean: row.mean }) + 1 : null,
      classSize: ranked.length,
    };
  });

  interface SubjectRow {
  student: any;
  score: number | null;
  absent: boolean;
  band: { label: string; name: string } | null;
  rank: number | null;
}

interface SubjectSelection {
  class: any;
  subject: any;
  students: SubjectRow[];
  stats: {
    assessed: number;
    average: number | null;
    high: number | null;
    low: number | null;
  };
}

// ---------------- Subject-teacher: per class, subject taught ----------------
const allAllocations = allocations.map((a) => ({ class: a.class, subject: a.subject }));

async function loadSubjectSelection(
  classId: string,
  subjectId: string,
): Promise<SubjectSelection | null> {
  const selClass = classes.find((c) => c.id === classId);
  const selSubject = allAllocations.find(
    (a) => a.class.id === classId && a.subject.id === subjectId,
  )?.subject;
  if (!selClass || !selSubject || !targetExam) return null;

  const studentsInClass = await db.student.findMany({
    where: {
      schoolId: school.id,
      status: "ACTIVE",
      classId: selClass.id,
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    include: { class: { select: { id: true, name: true } } },
  });
  const marks = await db.mark.findMany({
    where: {
      examId: targetExam.id,
      subjectId: selSubject.id,
      studentId: { in: studentsInClass.map((s) => s.id) },
    },
    include: { student: { select: { id: true } } },
  });
  const markByStudent = new Map<string, any>();
  for (const m of marks) markByStudent.set(m.studentId, m);

  const rows: SubjectRow[] = studentsInClass.map((student) => {
    const m = markByStudent.get(student.id) ?? {};
    const band =
      !m.absent && m.score != null ? gradeForScore(m.score, bands) : null;
    return { student, score: m.score, absent: m.absent, band, rank: null };
  });
  const scored = rows.filter((r) => r.score != null && !r.absent);
  const average =
    scored.length > 0
      ? scored.reduce((sum, r) => sum + (r.score as number), 0) / scored.length
      : null;
  const sorted = [...scored].sort((a, b) => (b.score as number) - (a.score as number));
  rows.forEach((row) => {
    row.rank =
      row.score != null && !row.absent ? sorted.indexOf(row) + 1 : null;
  });

  return {
    class: selClass,
    subject: selSubject,
    students: rows,
    stats: {
      assessed: scored.length,
      average,
      high: sorted[0]?.score ?? null,
      low: sorted[sorted.length - 1]?.score ?? null,
    },
  };
}

let subjectSelection: SubjectSelection | null = null;
let allSelections: SubjectSelection[] = [];

if (mode === "subject-teacher" && targetExam) {
  const defaultClass = allAllocations[0]?.class?.id ?? "";
  const classId = selectedClassId || defaultClass;
  const classForSubjects = allAllocations.find((a) => a.class.id === classId);
  const subjectId =
    selectedSubjectId ||
    (classForSubjects ? classForSubjects.subject.id : "");

  if (printAll) {
    for (const alloc of allAllocations) {
      const selection = await loadSubjectSelection(alloc.class.id, alloc.subject.id);
      if (selection) allSelections.push(selection);
    }
  } else {
    subjectSelection = await loadSubjectSelection(classId, subjectId);
  }
}

const canPrint =
  targetExam &&
  ((mode === "class-teacher" || mode === "school") && rankedReport.length > 0 ||
    (mode === "subject-teacher" && (printAll ? allSelections.length > 0 : subjectSelection)));

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Report cards"
          description={
            targetExam
              ? `${termLabel} · ${targetExam.name}`
              : termLabel
          }
          actions={
            canPrint ? <PrintButton label="Print report cards" /> : undefined
          }
        />

        {mode === "none" ? (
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
        ) : mode === "class-teacher" || mode === "school" ? (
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

            {rankedReport.length ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {rankedReport.map(({ student, marks, validCount, total, mean, classRank, classSize }) => (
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
                        marks.map((mark) => (
                          <div key={mark.id} className="flex items-center justify-between gap-3">
                            <span className="min-w-0 truncate text-muted">
                              {mark.subjectName}
                            </span>
                            <span className="flex shrink-0 items-center gap-1.5">
                              <span className="tabular font-medium text-ink">
                                {mark.absent
                                  ? "Absent"
                                  : mark.score != null
                                    ? `${mark.score}/${targetExam.maxMarks}`
                                    : "—"}
                              </span>
                              {mark.band ? (
                                <span className="rounded bg-canvas px-1.5 py-0.5 text-[11px] font-semibold text-muted">
                                  {mark.band.label}
                                </span>
                              ) : null}
                            </span>
                          </div>
                        ))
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
        ) : mode === "subject-teacher" ? (
          <>
            <form method="get" className="mb-6 flex flex-wrap items-center gap-2">
              <select
                name="exam"
                aria-label="Exam"
                className="form-select border-line text-xs w-auto min-w-44"
                defaultValue={targetExam.id}
              >
                {examOptions.map((exam) => (
                  <option key={exam.id} value={exam.id}>{exam.name}</option>
                ))}
              </select>
              <select
                name="class"
                aria-label="Class"
                className="form-select border-line text-xs w-auto min-w-44"
                defaultValue={subjectSelection?.class.id ?? ""}
              >
                <option value="">Select a class</option>
                {allAllocations.map((a) => (
                  <option key={a.class.id} value={a.class.id}>
                    {a.class.name}
                  </option>
                ))}
              </select>
              <select
                name="subject"
                aria-label="Subject"
                className="form-select border-line text-xs w-auto min-w-44"
                defaultValue={subjectSelection?.subject?.id ?? ""}
                disabled={!subjectSelection?.class}
              >
                <option value="">Select a subject</option>
                {allAllocations
                  .filter((a) => a.class.id === (subjectSelection?.class.id ?? ""))
                  .map((a) => (
                    <option key={a.subject.id} value={a.subject.id}>
                      {a.subject.name}
                    </option>
                  ))}
              </select>
              <label className="flex items-center gap-1.5 text-xs text-muted cursor-pointer">
                <input
                  name="scope"
                  type="radio"
                  value="all"
                  defaultChecked={printAll}
                  className="form-radio"
                />
                Print all my class-subject reports
              </label>
              <button type="submit" className={buttonStyles("secondary", "sm")}>
                View
              </button>
            </form>

            {subjectSelection ? (
              <Card className="p-0">
                <div className="border-b border-line p-4">
                  <h2 className="text-sm font-semibold text-ink">
                    {subjectSelection.class.name} · {subjectSelection.subject.name}
                  </h2>
                  <p className="mt-0.5 text-xs text-muted">
                    {termLabel} · {targetExam.name} · {subjectSelection.stats.assessed} learner{subjectSelection.stats.assessed === 1 ? "" : "s"} assessed
                  </p>
                </div>
                <TableShell>
                  <table className="table mb-0 text-left text-sm">
                    <thead>
                      <tr>
                        <Th>Learner</Th>
                        <Th className="text-right">Adm No</Th>
                        <Th className="text-right">Score</Th>
                        <Th>Grade</Th>
                        <Th className="text-right">Rank</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {subjectSelection.students.map((row) => {
                        const student = row.student;
                        const score = row.score ?? null;
                        const absent = row.absent ?? false;
                        const band = row.band;
                        return (
                          <tr key={student.id}>
                            <Td>
                              <span className="text-[13px] text-ink">
                                {student.firstName} {student.lastName}
                              </span>
                            </Td>
                            <Td className="text-right">
                              <span className="font-mono text-[11px] text-muted">
                                {student.admNo}
                              </span>
                            </Td>
                            <Td className="text-right">
                              <span className="tabular text-[13px]">
                                {absent ? "Absent" : score != null ? `${score} / ${targetExam.maxMarks}` : "—"}
                              </span>
                            </Td>
                            <Td>
                              {band ? (
                                <span className="rounded bg-canvas px-1.5 py-0.5 text-[11px] font-semibold text-muted">
                                  {band.label}
                                </span>
                              ) : (
                                <span className="text-xs text-muted">—</span>
                              )}
                            </Td>
                            <Td className="text-right">
                              <span className="tabular text-[13px] text-muted">
                                {row.rank != null ? row.rank : "—"}
                              </span>
                            </Td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </TableShell>
                <div className="p-4 border-t border-line grid gap-4 sm:grid-cols-4">
                  {[
                    ["Learners", String(subjectSelection.students.length)],
                    ["Assessed", String(subjectSelection.stats.assessed)],
                    [
                      "Average",
                      subjectSelection.stats.average != null
                        ? subjectSelection.stats.average.toFixed(1)
                        : "—",
                    ],
                    [
                      "Highest",
                      subjectSelection.stats.high != null
                        ? `${subjectSelection.stats.high} / ${targetExam.maxMarks}`
                        : "—",
                    ],
                  ].map(([label, value]) => (
                    <div key={label} className="bg-[var(--color-surface)] p-3 rounded-md">
                      <p className="text-xs font-bold uppercase text-muted">{label}</p>
                      <p className="tabular mt-1 text-sm font-semibold text-ink">{value}</p>
                    </div>
                  ))}
                </div>
              </Card>
            ) : (
              <div className="p-6">
                <EmptyState
                  icon={FileText}
                  title="Select a class and subject"
                  description="Choose a class you teach and the subject you teach in it to view results."
                />
              </div>
            )}
          </>
        ) : null}
      </div>

      {targetExam &&
      ((mode === "class-teacher" || mode === "school") && rankedReport.length > 0 ||
        (mode === "subject-teacher" && (printAll ? allSelections.length > 0 : subjectSelection))) ? (
        <div className="print-only">
          <div className="sheet-wrap">
            {mode === "subject-teacher" && printAll ? (
              allSelections.map((selection, index) => (
                <ReportSheet
                  key={selection.class.id + "-" + selection.subject.id}
                  pageBreak={index < allSelections.length - 1}
                >
                  <ClassSubjectSheet
                    school={school}
                    termLabel={termLabel}
                    targetExam={targetExam}
                    class={selection.class}
                    subject={selection.subject}
                    bands={bands}
                    user={user}
                    students={selection.students}
                  />
                </ReportSheet>
              ))
            ) : mode === "subject-teacher" ? (
              subjectSelection ? (
                <ReportSheet key="subject-report">
                  <ClassSubjectSheet
                    school={school}
                    termLabel={termLabel}
                    targetExam={targetExam}
                    class={subjectSelection.class}
                    subject={subjectSelection.subject}
                    bands={bands}
                    user={user}
                    students={subjectSelection.students}
                  />
                </ReportSheet>
              ) : null
            ) : (
              rankedReport.map((row, index) => {
                const { student, marks, validCount, total, mean, classRank, classSize } = row;
                const overallBand = gradeForScore(mean, bands);
                return (
                  <ReportSheet key={student.id} pageBreak={index < rankedReport.length - 1}>
                    <LearnerSheet
                      school={school}
                      termLabel={termLabel}
                      targetExam={targetExam}
                      student={student}
                      marks={marks}
                      validCount={validCount}
                      total={total}
                      mean={mean}
                      classRank={classRank}
                      classSize={classSize}
                      overallBand={overallBand}
                      bands={bands}
                    />
                  </ReportSheet>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}

function LearnerSheet({
  school,
  termLabel,
  targetExam,
  student,
  marks,
  validCount,
  total,
  mean,
  classRank,
  classSize,
  overallBand,
  bands,
}: {
  school: any;
  termLabel: string;
  targetExam: any;
  student: any;
  marks: any[];
  validCount: number;
  total: number;
  mean: number | null;
  classRank: number | null;
  classSize: number;
  overallBand: any;
  bands: any[];
}) {
  const attendanceRate =
    student.attendanceTotal > 0
      ? `${Math.round((student.attendancePresent / student.attendanceTotal) * 100)}%`
      : null;
  return (
    <ReportSheet key={student.id}>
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
                !mark.absent && mark.score != null ? gradeForScore(mark.score, bands) : null;
              return (
                <tr key={mark.id}>
                  <td>{mark.subjectName}</td>
                  <td>{mark.subjectCode}</td>
                  <td className="num">
                    {mark.absent
                      ? "Absent"
                      : mark.score != null
                        ? `${mark.score} / ${targetExam.maxMarks}`
                        : "—"}
                  </td>
                  <td>{band?.label ?? "—"}</td>
                  <td>
                    {band?.name ?? (mark.absent ? "Absent" : "Not graded")}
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

      <div className="doc-signatures">
        <div className="doc-signature-line">Class teacher</div>
        <div className="doc-signature-line">Principal</div>
      </div>

      <ReportFooter schoolName={school.name} />
    </ReportSheet>
  );
}

function ClassSubjectSheet({
  school,
  termLabel,
  targetExam,
  class: klass,
  subject,
  bands,
  user,
  students,
}: {
  school: any;
  termLabel: string;
  targetExam: any;
  class: any;
  subject: any;
  bands: any[];
  user: any;
  students: any[];
}) {
  return (
    <ReportSheet>
      <ReportHeader
        school={school}
        title="Class subject report"
        subtitle={`${termLabel} · ${targetExam.name}`}
        details={[
          { label: "Term", value: termLabel },
          { label: "Exam", value: targetExam.name },
          { label: "Class", value: klass.name },
          { label: "Subject", value: `${subject.name} (${subject.code})` },
        ]}
      />
      <h2 className="doc-section-title">Results for {subject.name}</h2>
      <p className="doc-note">
        Results for learners of {klass.name} in {subject.name}, taught by{" "}
        {user.staff?.name ?? "the subject teacher"}.
      </p>
      {students.length ? (
        <table className="doc-table">
          <thead>
            <tr>
              <th>Learner</th>
              <th className="num">Adm No</th>
              <th className="num">Score</th>
              <th>Grade</th>
              <th className="num">Rank</th>
            </tr>
          </thead>
          <tbody>
            {students.map((student) => {
              const score = student.score ?? null;
              const absent = student.absent ?? false;
              const band =
                !absent && score != null ? gradeForScore(score, bands) : null;
              return (
                <tr key={student.id}>
                  <td>{student.student.firstName} {student.student.lastName}</td>
                  <td className="num">
                    <span className="font-mono text-xs text-muted">
                      {student.student.admNo}
                    </span>
                  </td>
                  <td className="num">
                    {absent ? "Absent" : score != null ? `${score} / ${targetExam.maxMarks}` : "—"}
                  </td>
                  <td>{band?.label ?? "—"}</td>
                  <td className="num">
                    {student.rank != null ? student.rank : "—"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="doc-empty">No results recorded.</p>
      )}
      <ReportFooter schoolName={school.name} />
    </ReportSheet>
  );
}
