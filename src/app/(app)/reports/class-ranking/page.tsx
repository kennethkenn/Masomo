import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { isScopedRole, requireModule, teacherScope } from "@/lib/rbac";
import {
  Card,
  EmptyState,
  PageHeader,
  TableShell,
  Td,
  Th,
  buttonStyles,
} from "@/components/ui";
import { PrintButton } from "@/components/print-button";
import { ReportFooter, ReportHeader, ReportSheet } from "@/components/report-document";
import { examStatusLabel } from "@/lib/domain/defaults";
import { weightedStudentScore } from "@/lib/domain/academic";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) || "";
}

export default async function ClassRankingPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireCapability("reports.results");
  const school = await requireSchool();
  if (!requireModule(school.modules, "REPORTS")) redirect("/forbidden");
  const params = await searchParams;
  const isTeacher = isScopedRole(user.role);
  const scope = isTeacher ? teacherScope(user.staff) : { classIds: [], subjectIds: [] };
  const requestedClass = one(params.class);
  const classId = isTeacher
    ? scope.classIds.includes(requestedClass)
      ? requestedClass
      : scope.classIds[0] ?? ""
    : requestedClass;
  const termId = one(params.term);

  const [terms, classes, students, assessmentWeights] = await Promise.all([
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
    db.student.findMany({
      where: {
        schoolId: school.id,
        status: "ACTIVE",
        ...(isTeacher ? { classId: classId || "__none__" } : classId ? { classId } : {}),
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      include: {
        class: { select: { id: true, name: true } },
        marks: {
          where: isTeacher ? { subjectId: { in: scope.subjectIds } } : undefined,
          include: {
            exam: { select: { id: true, name: true, type: true, maxMarks: true, status: true, termId: true } },
            subject: { select: { name: true, code: true } },
          },
        },
      },
      take: 500,
    }),
    db.assessmentWeight.findMany({
      where: { schoolId: school.id },
      orderBy: [{ sortOrder: "asc" }],
    }),
  ]);

  const activeTerm = terms.find((t) => t.isActive);
  const effectiveTermId = termId || activeTerm?.id || "";
  const targetTerm = effectiveTermId
    ? terms.find((term) => term.id === effectiveTermId) ?? null
    : null;
  const targetTermLabel = targetTerm ? `${targetTerm.label} ${targetTerm.year}` : "All terms";
  const selectedClass = classes.find((c) => c.id === classId) ?? null;
  const classLabel = selectedClass?.name ?? (isTeacher ? "No class assigned" : "All classes");

  const weightConfigs = assessmentWeights.length
    ? assessmentWeights.map((item) => ({ key: item.key, weight: item.weight }))
    : [
      { key: "CAT", weight: 20 },
      { key: "MID_TERM", weight: 20 },
      { key: "END_TERM", weight: 60 },
      { key: "MOCK", weight: 0 },
    ];

  const ranked = students
    .map((student) => {
      const marks = student.marks.filter(
        (mark) =>
          mark.exam.status === "PUBLISHED" &&
          (!effectiveTermId || mark.exam.termId === effectiveTermId),
      );

      const subjectMap = new Map<string, typeof marks>();
      for (const mark of marks) {
        const subjectMarks = subjectMap.get(mark.subjectId) ?? [];
        subjectMarks.push(mark);
        subjectMap.set(mark.subjectId, subjectMarks);
      }

      const subjectScores = [...subjectMap.values()].map((subjectMarks) =>
        weightedStudentScore(
          subjectMarks.map((mark) => ({
            score: mark.score,
            absent: mark.absent,
            maxMarks: mark.exam.maxMarks,
            examType: mark.exam.type,
          })),
          weightConfigs,
        ),
      ).filter((score): score is number => score != null);

      const mean = subjectScores.length
        ? subjectScores.reduce((sum, score) => sum + score, 0) / subjectScores.length
        : null;
      const total = subjectScores.reduce((sum, score) => sum + score, 0);

      return {
        student,
        total: Math.round(total * 10) / 10,
        count: subjectScores.length,
        mean,
      };
    })
    .filter((row) => row.count > 0)
    .sort((a, b) => b.mean! - a.mean! || a.student.lastName.localeCompare(b.student.lastName));

  const rankedWithTies = ranked.map((row) => {
    const rank = ranked.findIndex(
      (candidate) => Math.abs((candidate.mean ?? -1) - (row.mean ?? -1)) < 0.0001,
    ) + 1;
    return { ...row, rank };
  });

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Class ranking"
          description={
            isTeacher ? "Your classes, ranked on the subjects you teach." : "Ranked by mean mark."
          }
          actions={
            activeTerm && ranked.length > 0 ? (
              <PrintButton label="Print ranking" />
            ) : undefined
          }
        />

        {!activeTerm ? (
          <div className="p-6">
            <EmptyState
              icon={GraduationCap}
              title="No active term"
              description="Set an active term in Settings › Terms & sessions before generating rankings."
            />
          </div>
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-center gap-3">
              <form method="get" className="flex flex-wrap items-center gap-2">
                <select
                  name="class"
                  aria-label="Class"
                  className="form-select border-line text-xs"
                  defaultValue={classId}
                >
                  {isTeacher ? null : <option value="">All classes</option>}
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  name="term"
                  aria-label="Term"
                  className="form-select border-line text-xs"
                  defaultValue={effectiveTermId}
                >
                  {terms.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label} {t.year}
                    </option>
                  ))}
                </select>
                <button type="submit" className={buttonStyles("secondary", "sm")}>
                  Filter
                </button>
              </form>
            </div>

            <Card className="p-0">
              <TableShell>
                <table className="table table-hover mb-0 text-left text-sm">
                  <thead>
                    <tr>
                      <Th>Rank</Th>
                      <Th>Learner</Th>
                      <Th>Class</Th>
                      <Th className="text-right">Total</Th>
                      <Th className="text-right">Subjects</Th>
                      <Th className="text-right">Mean</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {ranked.length ? (
                      rankedWithTies.map((r, i) => (
                        <tr key={r.student.id} className="group hover:bg-canvas/50">
                          <Td className="font-semibold text-ink">{r.rank}</Td>
                          <Td>
                            <Link
                              href={`/students/${r.student.id}`}
                              className="block text-sm font-medium text-ink group-hover:text-brand"
                            >
                              {r.student.firstName} {r.student.lastName}
                            </Link>
                            <p className="text-xs text-muted">{r.student.admNo}</p>
                          </Td>
                          <Td>
                            <span className="text-xs text-muted">
                              {r.student.class?.name ?? "Unassigned"}
                            </span>
                          </Td>
                          <Td className="text-right tabular">
                            <span className="text-sm font-semibold text-ink">{r.total}</span>
                          </Td>
                          <Td className="text-right tabular">
                            <span className="text-xs text-muted">{r.count}</span>
                          </Td>
                          <Td className="text-right tabular">
                            <span className="text-sm font-semibold text-ink">
                              {r.mean!.toFixed(1)}
                            </span>
                          </Td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-xs text-muted">
                          No ranked results found for the selected class and term.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </TableShell>
            </Card>
          </>
        )}
      </div>

      {activeTerm && ranked.length > 0 ? (
        <div className="print-only">
          <div className="sheet-wrap">
            <ReportSheet>
              <ReportHeader
                school={school}
                title="Class ranking"
                subtitle={`${classLabel} · ${targetTermLabel}`}
                details={[
                  { label: "Class", value: classLabel },
                  { label: "Term", value: targetTermLabel },
                  { label: "Learners", value: String(ranked.length) },
                ]}
              />
              <table className="doc-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Adm No</th>
                    <th>Learner</th>
                    <th>Class</th>
                    <th className="num">Subjects</th>
                    <th className="num">Total</th>
                    <th className="num">Mean</th>
                  </tr>
                </thead>
                <tbody>
                  {rankedWithTies.map((row) => (
                    <tr key={row.student.id}>
                      <td>{row.rank}</td>
                      <td>{row.student.admNo}</td>
                      <td>
                        {row.student.firstName} {row.student.lastName}
                      </td>
                      <td>{row.student.class?.name ?? "Unassigned"}</td>
                      <td className="num">{row.count}</td>
                      <td className="num">{row.total}</td>
                      <td className="num">{row.mean!.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="doc-note">
                Ranked by mean score across published exams
                {termId ? ` for ${targetTermLabel}` : " across all terms"}.
                {isTeacher ? " Only the subjects assigned to this teacher are included." : ""}
              </p>
              <ReportFooter schoolName={school.name} />
            </ReportSheet>
          </div>
        </div>
      ) : null}
    </>
  );
}
