import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FileText, Users } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { getGradeBands, requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { isScopedRole, requireModule } from "@/lib/rbac";
import { gradeForScore } from "@/lib/domain/defaults";
import {
  assessmentCategoryScores,
  assessmentWeightKey,
  weightedSubjectScore,
  type AssessmentWeightConfig,
  type WeightedMark,
} from "@/lib/domain/academic";
import {
  Alert,
  Badge,
  Card,
  EmptyState,
  PageHeader,
  Select,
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

type Scope = "all-students" | "by-class" | "by-subject";

interface MarkRow {
  id: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  score: number | null;
  maxMarks: number;
  absent: boolean;
  band: { label: string; name: string } | null;
  assessmentScores?: Record<string, number | null>;
}

interface AssessmentCategory {
  key: string;
  label: string;
}

function compactCategoryLabel(category: AssessmentCategory) {
  const labels: Record<string, string> = {
    CAT: "CAT",
    MID_TERM: "Mid",
    END_TERM: "End",
    MOCK: "Mock",
  };
  return labels[category.key] ?? category.label;
}

function categoryScores(
  marks: WeightedMark[],
  weights: AssessmentWeightConfig[],
  categories: AssessmentCategory[],
) {
  const scoreByCategory = new Map(
    assessmentCategoryScores(marks, weights).map(({ key, score }) => [key, score]),
  );
  return Object.fromEntries(
    categories.map(({ key }) => [key, scoreByCategory.get(key) ?? null]),
  );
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
      maxMarks: mark.exam.maxMarks,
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
  const examSelection = one(params.exam);
  const isCombined = examSelection === "combined";
  const examId = isCombined ? "" : examSelection;
  const scope = (one(params.scope) as Scope) || "all-students";
  const selectedClassId = one(params.class);
  const selectedSubjectId = one(params.subject);
  const isTeacher = isScopedRole(user.role);
  const staffId = user.staff?.id ?? "";

  const [terms, classes, bands, assessmentWeights, allocations, classTeacherClasses, subjects] =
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
      db.assessmentWeight.findMany({
        where: { schoolId: school.id },
        orderBy: [{ sortOrder: "asc" }],
      }),
      isTeacher ? db.allocation.findMany({
        where: { teacherId: staffId },
        include: { class: true, subject: true },
      }) : [],
      isTeacher ? db.schoolClass.findMany({
        where: { schoolId: school.id, classTeacherId: staffId },
      }) : [],
      db.subject.findMany({
        where: { schoolId: school.id },
        orderBy: [{ name: "asc" }],
      }),
    ]);

  // Classes/subjects the user may report on.
  const reportableClasses =
    isTeacher
      ? scope === "by-subject"
        ? [...new Map(allocations.map((a) => [a.class.id, a.class])).values()]
        : classTeacherClasses
      : classes;
  const reportableSubjects =
    isTeacher
      ? [...new Map(allocations.map((a) => [a.subject.id, a.subject])).values()]
      : subjects;

  const effectiveSelectedClassId =
    selectedClassId && reportableClasses.some((item) => item.id === selectedClassId)
      ? selectedClassId
      : reportableClasses[0]?.id ?? "";
  const effectiveClassAllocations = allocations.filter(
    (allocation) => allocation.class.id === effectiveSelectedClassId,
  );
  const effectiveSelectedSubjectId = isTeacher
    ? selectedSubjectId && effectiveClassAllocations.some((allocation) => allocation.subject.id === selectedSubjectId)
      ? selectedSubjectId
      : effectiveClassAllocations[0]?.subject.id ?? ""
    : selectedSubjectId && reportableSubjects.some((subject) => subject.id === selectedSubjectId)
      ? selectedSubjectId
      : reportableSubjects[0]?.id ?? "";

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

  const activeTermId = activeTerm.id;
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
    select: { id: true, name: true, maxMarks: true, type: true },
  });
  const examOptions =
    targetExam && !termExams.some((exam) => exam.id === targetExam.id)
      ? [{ id: targetExam.id, name: targetExam.name, maxMarks: targetExam.maxMarks }, ...termExams]
      : termExams;
  const reportLabel = isCombined ? "Combined results" : targetExam?.name ?? "";
  const resultMaxMarks = isCombined ? 100 : targetExam?.maxMarks ?? 100;

  const weightConfigs = assessmentWeights.length
    ? assessmentWeights.map((item) => ({ key: item.key, weight: item.weight }))
    : [
      { key: "CAT", weight: 20 },
      { key: "MID_TERM", weight: 20 },
      { key: "END_TERM", weight: 60 },
      { key: "MOCK", weight: 0 },
    ];
  const examCategories = new Set<string>(termExams.map((exam) => assessmentWeightKey(exam.type)));
  const categoryFallbackLabels: Record<string, string> = {
    CAT: "CAT",
    MID_TERM: "Mid-Term",
    END_TERM: "End-Term",
    MOCK: "Mock",
  };
  const combinedCategories = weightConfigs
    .filter((item) => item.weight > 0 && examCategories.has(item.key))
    .map((item) => ({
      key: item.key,
      label: assessmentWeights.find((weight) => weight.key === item.key)?.label ?? categoryFallbackLabels[item.key] ?? item.key,
    }));
  const SCOPE_OPTIONS: { value: Scope; label: string; hint: string }[] = [
    { value: "all-students", label: "All students", hint: "One report card per learner, every subject" },
    { value: "by-class", label: "By class", hint: "Pick a class; one report card per learner" },
    { value: "by-subject", label: "By subject", hint: "Pick a subject; ranked results per class" },
  ];

  // ---------------- Load data for per-student views (all-students / by-class) ----------------
  let studentRows: {
    student: any;
    marks: MarkRow[];
    validCount: number;
    total: number;
    mean: number | null;
    classRank: number | null;
    classSize: number;
  }[] = [];

  if ((scope === "all-students" || scope === "by-class") && targetExam && reportableClasses.length) {
    const classIds = scope === "by-class" && effectiveSelectedClassId
      ? [effectiveSelectedClassId]
      : reportableClasses.map((c) => c.id);
    const students = await db.student.findMany({
      where: {
        schoolId: school.id,
        status: "ACTIVE",
        classId: { in: classIds },
      },
      orderBy: [{ class: { level: "asc" } }, { lastName: "asc" }, { firstName: "asc" }],
      include: {
        class: { select: { id: true, name: true } },
        marks: {
          where: {
            exam: { termId: activeTerm.id, status: "PUBLISHED" },
          },
          include: {
            subject: { select: { name: true, code: true } },
            exam: { select: { id: true, type: true, maxMarks: true } },
          },
        },
      },
      take: 500,
    });

    const rows = students.map((student) => {
      const targetMarks = student.marks.filter((mark) => mark.exam.id === targetExam.id);
      const marks = isCombined
        ? [...new Map(student.marks.map((mark) => [mark.subjectId, mark])).values()]
          .map((sample) => {
            const subjectMarks = student.marks.filter((mark) => mark.subjectId === sample.subjectId);
            const weightedMarks = subjectMarks.map((mark) => ({
              score: mark.score,
              absent: mark.absent,
              maxMarks: mark.exam.maxMarks,
              examType: mark.exam.type,
            }));
            const score = weightedSubjectScore(weightedMarks, weightConfigs);
            const band = score != null ? gradeForScore(score, bands) : null;
            return {
              id: sample.subjectId,
              subjectId: sample.subjectId,
              subjectName: sample.subject.name,
              subjectCode: sample.subject.code,
              score,
              maxMarks: 100,
              absent: score == null && subjectMarks.length > 0 && subjectMarks.every((mark) => mark.absent),
              band,
              assessmentScores: categoryScores(weightedMarks, weightConfigs, combinedCategories),
            };
          })
        : buildMarks(targetMarks, bands);

      const subjectMap = new Map<string, typeof student.marks>();
      for (const mark of isCombined ? student.marks : targetMarks) {
        const subjectMarks = subjectMap.get(mark.subjectId) ?? [];
        subjectMarks.push(mark);
        subjectMap.set(mark.subjectId, subjectMarks);
      }

      const subjectScores = [...subjectMap.values()].map((subjectMarks) =>
        isCombined
          ? weightedSubjectScore(
            subjectMarks.map((mark) => ({
              score: mark.score,
              absent: mark.absent,
              maxMarks: mark.exam.maxMarks,
              examType: mark.exam.type,
            })),
            weightConfigs,
          )
          : subjectMarks[0]?.score != null && !subjectMarks[0].absent && subjectMarks[0].exam.maxMarks > 0
            ? (subjectMarks[0].score / subjectMarks[0].exam.maxMarks) * 100
            : null,
      ).filter((score): score is number => score != null);

      const total = subjectScores.reduce((sum, score) => sum + score, 0);
      const mean = subjectScores.length
        ? total / subjectScores.length
        : null;

      return {
        student,
        marks,
        validCount: subjectScores.length,
        total: Math.round(total * 10) / 10,
        mean,
      };
    });

    const rankGroups = new Map<string, { studentId: string; mean: number | null }[]>();
    for (const row of rows) {
      const key = row.student.classId ?? "__unassigned__";
      const group = rankGroups.get(key) ?? [];
      group.push({ studentId: row.student.id, mean: row.mean });
      rankGroups.set(key, group);
    }
    studentRows = rows.map((row) => {
      const group = rankGroups.get(row.student.classId ?? "__unassigned__") ?? [];
      const ranked = group
        .filter((item) => item.mean != null)
        .sort((a, b) => b.mean! - a.mean!);
      const rankIndex = ranked.findIndex((item) => item.studentId === row.student.id);
      const classRank = rankIndex >= 0 && row.mean != null
        ? ranked.filter((item) => item.mean! > row.mean!).length + 1
        : null;
      return {
        ...row,
        classRank,
        classSize: ranked.length,
      };
    });
  }

  // ---------------- Load data for by-subject view ----------------
  interface SubjectRow {
    student: any;
    score: number | null;
    absent: boolean;
    band: { label: string; name: string } | null;
    rank: number | null;
    assessmentScores?: Record<string, number | null>;
  }
  interface SubjectSelection {
    class: any;
    subject: any;
    students: SubjectRow[];
    stats: { assessed: number; average: number | null; high: number | null; low: number | null };
  }

  async function loadSubjectSelection(classId: string, subjectId: string): Promise<SubjectSelection | null> {
    const selClass = reportableClasses.find((c) => c.id === classId);
    const selSubject = reportableSubjects.find((s) => s.id === subjectId);
    if (!selClass || !selSubject || !targetExam) return null;
    if (isTeacher && !allocations.some((allocation) => allocation.class.id === classId && allocation.subject.id === subjectId)) return null;

    const studentsInClass = await db.student.findMany({
      where: { schoolId: school.id, status: "ACTIVE", classId: selClass.id },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    });
    const marks = await db.mark.findMany({
      where: {
        ...(isCombined
          ? { exam: { termId: activeTermId, status: "PUBLISHED" } }
          : { examId: targetExam.id }),
        subjectId: selSubject.id,
        studentId: { in: studentsInClass.map((s) => s.id) },
      },
      include: { exam: { select: { type: true, maxMarks: true } } },
    });
    const marksByStudent = new Map<string, any[]>();
    for (const mark of marks) {
      const studentMarks = marksByStudent.get(mark.studentId) ?? [];
      studentMarks.push(mark);
      marksByStudent.set(mark.studentId, studentMarks);
    }

    const rows: SubjectRow[] = studentsInClass.map((student) => {
      const studentMarks = marksByStudent.get(student.id) ?? [];
      const selectedMark = studentMarks.find((mark) => mark.examId === targetExam.id);
      const weightedMarks = studentMarks.map((mark) => ({
        score: mark.score,
        absent: mark.absent,
        maxMarks: mark.exam.maxMarks,
        examType: mark.exam.type,
      }));
      const score = isCombined
        ? weightedSubjectScore(weightedMarks, weightConfigs)
        : selectedMark?.score ?? null;
      const absent = isCombined
        ? score == null && studentMarks.length > 0 && studentMarks.every((mark) => mark.absent)
        : selectedMark?.absent ?? false;
      const band = !absent && score != null ? gradeForScore(score, bands) : null;
      return {
        student,
        score,
        absent,
        band,
        rank: null,
        assessmentScores: isCombined
          ? categoryScores(weightedMarks, weightConfigs, combinedCategories)
          : undefined,
      };
    });
    const scored = rows.filter((r) => r.score != null && !r.absent);
    const average =
      scored.length > 0
        ? scored.reduce((sum, r) => sum + (r.score as number), 0) / scored.length
        : null;
    const sorted = [...scored].sort((a, b) => (b.score as number) - (a.score as number));
    rows.forEach((row) => {
      row.rank = row.score != null && !row.absent ? sorted.indexOf(row) + 1 : null;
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
  const printAll = one(params.print) === "all";

  if (scope === "by-subject" && targetExam && reportableClasses.length && reportableSubjects.length) {
    const classId = effectiveSelectedClassId;
    const subjectId = effectiveSelectedSubjectId;

    if (printAll) {
      for (const alloc of allocations) {
        const selection = await loadSubjectSelection(alloc.class.id, alloc.subject.id);
        if (selection) allSelections.push(selection);
      }
    } else {
      subjectSelection = await loadSubjectSelection(classId, subjectId);
    }
  }

  const canPrint =
    targetExam &&
    ((scope === "all-students" || scope === "by-class") && studentRows.length > 0 ||
      (scope === "by-subject" && (printAll ? allSelections.length > 0 : subjectSelection)));

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Report cards"
          description={
            targetExam
              ? `${termLabel} · ${reportLabel}`
              : termLabel
          }
          actions={
            canPrint ? <PrintButton label="Print report cards" /> : undefined
          }
        />

        {!isTeacher && reportableClasses.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Users}
              title="No classes"
              description="Create classes under Academic Structure before generating report cards."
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
            <div className="mb-6 rounded-md border border-line p-4">
              <form method="get" className="flex flex-wrap items-center gap-3">
                <Select
                  name="scope"
                  defaultValue={scope}
                  aria-label="Report scope"
                  className="w-auto min-w-52"
                >
                  {SCOPE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </Select>
                <Select
                  name="exam"
                  aria-label="Exam"
                  className="w-auto min-w-44"
                  defaultValue={isCombined ? "combined" : targetExam.id}
                >
                  <option value="combined">Combined (weighted)</option>
                  {examOptions.map((exam) => (
                    <option key={exam.id} value={exam.id}>{exam.name}</option>
                  ))}
                </Select>
                {(scope === "by-class" || scope === "by-subject") && reportableClasses.length > 0 && (
                  <Select
                    name="class"
                    aria-label="Class"
                    className="w-auto min-w-44"
                    defaultValue={effectiveSelectedClassId}
                  >
                    <option value="">Select a class</option>
                    {reportableClasses.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </Select>
                )}
                {scope === "by-subject" && reportableSubjects.length > 0 && (
                  <>
                    <Select
                      name="subject"
                      aria-label="Subject"
                      className="w-auto min-w-44"
                      defaultValue={effectiveSelectedSubjectId}
                      disabled={false}
                    >
                      <option value="">Select a subject</option>
                      {(isTeacher
                        ? effectiveClassAllocations.map((allocation) => allocation.subject)
                        : reportableSubjects
                      ).map((subject) => (
                        <option key={subject.id} value={subject.id}>{subject.name}</option>
                      ))}
                    </Select>
                    <label className="flex items-center gap-1.5 text-xs text-muted cursor-pointer ml-3">
                      <input
                        name="print"
                        type="radio"
                        value="all"
                        defaultChecked={printAll}
                        className="form-radio"
                      />
                      Print all my class-subject reports
                    </label>
                  </>
                )}
                <button type="submit" className={buttonStyles("secondary", "sm")}>
                  View
                </button>
              </form>
              <p className="mt-2 text-xs text-muted">
                {SCOPE_OPTIONS.find((o) => o.value === scope)?.hint}
              </p>
            </div>

            {scope === "by-subject" ? (
              <>
                {subjectSelection || printAll ? (
                  <div className="mb-4">
                    {printAll ? (
                      <p className="text-xs text-muted">
                        {allSelections.length} class-subject report{allSelections.length === 1 ? "" : "s"} selected.
                      </p>
                    ) : subjectSelection ? (
                      <Card className="p-0">
                        <div className="border-b border-line p-4">
                          <h2 className="text-sm font-semibold text-ink">
                            {subjectSelection.class.name} · {subjectSelection.subject.name}
                          </h2>
                          <p className="mt-0.5 text-xs text-muted">
                            {termLabel} · {reportLabel} · {subjectSelection.stats.assessed} learner{subjectSelection.stats.assessed === 1 ? "" : "s"} assessed
                          </p>
                        </div>
                        <TableShell>
                          <table className="table mb-0 text-left text-sm">
                            <thead>
                              <tr>
                                <Th>Learner</Th>
                                <Th className="text-right">Adm No</Th>
                                {isCombined ? (
                                  <>
                                    {combinedCategories.map((category) => <Th key={category.key} className="text-right">{category.label}</Th>)}
                                    <Th className="text-right">Weighted</Th>
                                  </>
                                ) : (
                                  <>
                                    <Th className="text-right">Score</Th>
                                    <Th>Grade</Th>
                                  </>
                                )}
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
                                    {isCombined ? (
                                      <>
                                        {combinedCategories.map((category) => (
                                          <Td key={category.key} className="tabular text-right">
                                            {row.assessmentScores?.[category.key]?.toFixed(1) ?? "-"}
                                          </Td>
                                        ))}
                                        <Td className="tabular text-right font-semibold">
                                          {score?.toFixed(1) ?? "-"}
                                        </Td>
                                      </>
                                    ) : (
                                      <>
                                        <Td className="text-right">
                                          <span className="tabular text-[13px]">
                                            {absent ? "Absent" : score != null ? `${score} / ${resultMaxMarks}` : "-"}
                                          </span>
                                        </Td>
                                        <Td>
                                          {band ? (
                                            <span className="rounded bg-canvas px-1.5 py-0.5 text-[11px] font-semibold text-muted">
                                              {band.label}
                                            </span>
                                          ) : (
                                            <span className="text-xs text-muted">-</span>
                                          )}
                                        </Td>
                                      </>
                                    )}
                                    <Td className="text-right">
                                      <span className="tabular text-[13px] text-muted">
                                        {row.rank != null ? row.rank : "-"}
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
                              isCombined ? "Weighted average" : "Average",
                              subjectSelection.stats.average != null
                                ? subjectSelection.stats.average.toFixed(1)
                                : "-",
                            ],
                            [
                              "Highest",
                              subjectSelection.stats.high != null
                                ? isCombined
                                  ? subjectSelection.stats.high.toFixed(1)
                                  : `${subjectSelection.stats.high} / ${resultMaxMarks}`
                                : "-",
                            ],
                          ].map(([label, value]) => (
                            <div key={label} className="bg-[var(--color-surface)] p-3 rounded-md">
                              <p className="text-xs font-bold uppercase text-muted">{label}</p>
                              <p className="tabular mt-1 text-sm font-semibold text-ink">{value}</p>
                            </div>
                          ))}
                        </div>
                      </Card>
                    ) : null}
                  </div>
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
            ) : (
              <>
                {studentRows.length ? (
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {studentRows.map(({ student, marks, validCount, total, mean, classRank, classSize }) => (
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
                          <Badge tone="neutral">{student.class?.name ?? "-"}</Badge>
                        </div>
                        {isCombined ? (
                          marks.length ? (
                            <div className="overflow-x-auto">
                              <table className="w-full min-w-[25rem] text-left text-xs">
                                <thead>
                                  <tr className="border-b border-line">
                                    <th className="pb-2 font-medium text-muted">Subject</th>
                                    {combinedCategories.map((category) => (
                                      <th key={category.key} className="pb-2 text-right font-medium text-muted" title={category.label}>
                                        {compactCategoryLabel(category)}
                                      </th>
                                    ))}
                                    <th className="pb-2 text-right font-medium text-muted" title="Weighted result">Weighted</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {marks.map((mark) => (
                                    <tr key={mark.id} className="border-b border-line/60 last:border-0">
                                      <td className="py-2 pr-2 text-muted">{mark.subjectName}</td>
                                      {combinedCategories.map((category) => (
                                        <td key={category.key} className="tabular py-2 pl-2 text-right">
                                          {mark.assessmentScores?.[category.key]?.toFixed(1) ?? "-"}
                                        </td>
                                      ))}
                                      <td className="tabular py-2 pl-2 text-right font-semibold text-brand">
                                        {mark.score?.toFixed(1) ?? "-"}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          ) : (
                            <p className="text-xs text-muted">No marks recorded.</p>
                          )
                        ) : (
                          <div className="space-y-2 text-xs">
                            {marks.length ? (
                              marks.map((mark) => (
                                <div key={mark.id} className="flex items-center justify-between gap-3">
                                  <span className="min-w-0 truncate text-muted">{mark.subjectName}</span>
                                  <span className="flex shrink-0 items-center gap-1.5">
                                    <span className="tabular font-medium text-ink">
                                      {mark.absent
                                        ? "Absent"
                                        : mark.score != null
                                          ? `${mark.score.toFixed(1)}/${mark.maxMarks}`
                                          : "-"}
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
                        )}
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
                                {classRank != null ? `${classRank} of ${classSize}` : "-"}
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
          </>
        )}
      </div>

      {targetExam &&
        ((scope === "all-students" || scope === "by-class") && studentRows.length > 0 ||
          (scope === "by-subject" && (printAll ? allSelections.length > 0 : subjectSelection))) ? (
        <div className="print-only">
          <div className="sheet-wrap">
            {scope === "by-subject" && printAll ? (
              allSelections.map((selection, index) => (
                <ReportSheet
                  key={selection.class.id + "-" + selection.subject.id}
                  pageBreak={index < allSelections.length - 1}
                >
                  <ClassSubjectSheet
                    school={school}
                    termLabel={termLabel}
                    reportLabel={reportLabel}
                    resultMaxMarks={resultMaxMarks}
                    isCombined={isCombined}
                    combinedCategories={combinedCategories}
                    class={selection.class}
                    subject={selection.subject}
                    bands={bands}
                    user={user}
                    students={selection.students}
                  />
                </ReportSheet>
              ))
            ) : scope === "by-subject" ? (
              subjectSelection ? (
                <ReportSheet key="subject-report">
                  <ClassSubjectSheet
                    school={school}
                    termLabel={termLabel}
                    reportLabel={reportLabel}
                    resultMaxMarks={resultMaxMarks}
                    isCombined={isCombined}
                    combinedCategories={combinedCategories}
                    class={subjectSelection.class}
                    subject={subjectSelection.subject}
                    bands={bands}
                    user={user}
                    students={subjectSelection.students}
                  />
                </ReportSheet>
              ) : null
            ) : (
              studentRows.map((row, index) => {
                const { student, marks, validCount, total, mean, classRank, classSize } = row;
                const overallBand = gradeForScore(mean, bands);
                return (
                  <ReportSheet key={student.id} pageBreak={index < studentRows.length - 1}>
                    <LearnerSheet
                      school={school}
                      termLabel={termLabel}
                      reportLabel={reportLabel}
                      isCombined={isCombined}
                      combinedCategories={combinedCategories}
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
  reportLabel,
  isCombined,
  combinedCategories,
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
  reportLabel: string;
  isCombined: boolean;
  combinedCategories: AssessmentCategory[];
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
        title={reportLabel === "Combined results" ? "Combined learner report card" : "Learner report card"}
        subtitle={`${termLabel} · ${reportLabel}`}
        details={[
          { label: "Term", value: termLabel },
          { label: "Assessment", value: reportLabel },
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
              {isCombined ? (
                <>
                  {combinedCategories.map((category) => <th key={category.key} className="num">{category.label}</th>)}
                  <th className="num">Weighted</th>
                </>
              ) : (
                <>
                  <th className="num">Score</th>
                  <th>Grade</th>
                </>
              )}
              {!isCombined ? <th>Descriptor</th> : null}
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
                  {isCombined ? (
                    <>
                      {combinedCategories.map((category) => (
                        <td key={category.key} className="num">
                          {mark.assessmentScores?.[category.key]?.toFixed(1) ?? "-"}
                        </td>
                      ))}
                      <td className="num font-semibold">{mark.score?.toFixed(1) ?? "-"}</td>
                    </>
                  ) : (
                    <>
                      <td className="num">
                        {mark.absent
                          ? "Absent"
                          : mark.score != null
                            ? `${mark.score.toFixed(1)} / ${mark.maxMarks}`
                            : "-"}
                      </td>
                      <td>{band?.label ?? "-"}</td>
                    </>
                  )}
                  {!isCombined ? (
                    <td>{band?.name ?? (mark.absent ? "Absent" : "Not graded")}</td>
                  ) : null}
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
            value: validCount ? String(total) : "-",
            hint: validCount ? `${validCount} subjects` : undefined,
          },
          {
            label: isCombined ? "Weighted mean" : "Mean score",
            value: mean != null ? mean.toFixed(1) : "-",
          },
          ...(!isCombined
            ? [{
              label: "Overall grade",
              value: overallBand?.label ?? "-",
              hint: overallBand?.name,
            }]
            : []),
          {
            label: "Class rank",
            value: classRank != null ? `${classRank} of ${classSize}` : "-",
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
  reportLabel,
  resultMaxMarks,
  isCombined,
  combinedCategories,
  class: klass,
  subject,
  bands,
  user,
  students,
}: {
  school: any;
  termLabel: string;
  reportLabel: string;
  resultMaxMarks: number;
  isCombined: boolean;
  combinedCategories: AssessmentCategory[];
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
        subtitle={`${termLabel} · ${reportLabel}`}
        details={[
          { label: "Term", value: termLabel },
          { label: "Assessment", value: reportLabel },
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
              {isCombined ? (
                <>
                  {combinedCategories.map((category) => <th key={category.key} className="num">{category.label}</th>)}
                  <th className="num">Weighted</th>
                </>
              ) : (
                <>
                  <th className="num">Score</th>
                  <th>Grade</th>
                </>
              )}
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
                <tr key={student.student.id}>
                  <td>
                    {student.student.firstName} {student.student.lastName}
                  </td>
                  <td className="num">
                    <span className="font-mono text-xs text-muted">
                      {student.student.admNo}
                    </span>
                  </td>
                  {isCombined ? (
                    <>
                      {combinedCategories.map((category) => (
                        <td key={category.key} className="num">
                          {student.assessmentScores?.[category.key]?.toFixed(1) ?? "-"}
                        </td>
                      ))}
                      <td className="num font-semibold">{student.score?.toFixed(1) ?? "-"}</td>
                    </>
                  ) : (
                    <>
                      <td className="num">
                        {absent ? "Absent" : score != null ? `${score.toFixed(1)} / ${resultMaxMarks}` : "-"}
                      </td>
                      <td>{band?.label ?? "-"}</td>
                    </>
                  )}
                  <td className="num">
                    {student.rank != null ? student.rank : "-"}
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
