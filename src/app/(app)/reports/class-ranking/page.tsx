import Link from "next/link";
import { ArrowLeft, FileText, GraduationCap, Printer, Users } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { isScopedRole, requireModule, teacherScope } from "@/lib/rbac";
import { formatDate, formatKES } from "@/lib/domain/format";
import { Badge, Button, Card, EmptyState, PageHeader, SectionHeading, TableShell, Td, Th, buttonStyles } from "@/components/ui";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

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
  const requestedClass = (Array.isArray(params.class) ? params.class[0] : params.class) ?? "";
  const classId = isTeacher
    ? scope.classIds.includes(requestedClass)
      ? requestedClass
      : scope.classIds[0] ?? ""
    : requestedClass;
  const termId = (Array.isArray(params.term) ? params.term[0] : params.term) ?? "";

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
            exam: { select: { id: true, name: true, maxMarks: true, status: true, termId: true } },
            subject: { select: { name: true, code: true } },
          },
        },
      },
      take: 500,
    }),
  ]);

  const activeTerm = terms.find((t) => t.isActive);
  const targetTermId = (termId ?? activeTerm?.id) ?? "";

  const ranked = students
    .map((student) => {
      const marks = student.marks.filter(
        (m) => m.exam.status === "PUBLISHED" && (!targetTermId || m.exam.termId === targetTermId),
      );
      const validScores = marks.filter((m) => m.score != null && !m.absent);
      const total = validScores.reduce((sum, m) => sum + (m.score ?? 0), 0);
      const count = validScores.length;
      return {
        student,
        total,
        count,
        mean: count ? total / count : null,
      };
    })
    .filter((r) => r.count > 0)
    .sort((a, b) => b.mean! - a.mean!);

  return (
    <>
      <PageHeader
        title="Class ranking"
        description={isTeacher ? "Your classes, ranked on the subjects you teach." : "Ranked by mean mark."}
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
            <form method="get" className="flex items-center gap-2">
              <select name="class" className="form-select border-line text-xs" defaultValue={classId}>
                {isTeacher ? null : <option value="">All classes</option>}
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <select name="term" className="form-select border-line text-xs" defaultValue={termId}>
                <option value="">All terms</option>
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
                    ranked.map((r, i) => (
                      <tr key={r.student.id} className="group hover:bg-canvas/50">
                        <Td className="font-semibold text-ink">{i + 1}</Td>
                        <Td>
                          <Link href={`/students/${r.student.id}`} className="block text-sm font-medium text-ink group-hover:text-brand">
                            {r.student.firstName} {r.student.lastName}
                          </Link>
                          <p className="text-xs text-muted">{r.student.admNo}</p>
                        </Td>
                        <Td>
                          <span className="text-xs text-muted">{r.student.class?.name ?? "Unassigned"}</span>
                        </Td>
                        <Td className="text-right tabular">
                          <span className="text-sm font-semibold text-ink">{r.total}</span>
                        </Td>
                        <Td className="text-right tabular">
                          <span className="text-xs text-muted">{r.count}</span>
                        </Td>
                        <Td className="text-right tabular">
                          <span className="text-sm font-semibold text-ink">{r.mean!.toFixed(1)}</span>
                        </Td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="text-center text-xs text-muted py-8">
                        No ranked results found for the selected class and term.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </TableShell>
          </Card>

          <div className="mt-4 flex items-center gap-2">
            <Button variant="ghost">
              <Printer className="size-4" /> Print ranking
            </Button>
          </div>
        </>
      )}
    </>
  );
}
