import Link from "next/link";
import { ArrowLeft, FileBarChart, Printer, Users, Wallet } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { can, requireModule } from "@/lib/rbac";
import { formatDate, formatKES } from "@/lib/domain/format";
import { Button, Card, EmptyState, PageHeader, SectionHeading, StatCard, TableShell, Td, Th, buttonStyles } from "@/components/ui";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function TermSummaryPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireCapability("reports.overview");
  const school = await requireSchool();
  const showResults = can(user.role, "reports.results");
  const showFinance = can(user.role, "reports.finance");
  if (!requireModule(school.modules, "REPORTS")) redirect("/forbidden");
  const params = await searchParams;
  const termId = (Array.isArray(params.term) ? params.term[0] : params.term) ?? "";

  const [terms, classes, students, exams, payments, charges] = await Promise.all([
    db.term.findMany({
      where: { schoolId: school.id },
      orderBy: [{ year: "desc" }, { label: "asc" }],
    }),
    db.schoolClass.findMany({
      where: { schoolId: school.id },
      orderBy: [{ level: "asc" }, { name: "asc" }],
    }),
    db.student.count({ where: { schoolId: school.id, status: "ACTIVE" } }),
    db.exam.findMany({
      where: { schoolId: school.id, ...(termId ? { termId } : {}) },
      orderBy: { createdAt: "desc" },
      include: { term: { select: { label: true, year: true } } },
      take: 50,
    }),
    db.payment.aggregate({
      where: { schoolId: school.id, ...(termId ? { termId } : {}) },
      _sum: { amount: true },
      _count: true,
    }),
    db.charge.findMany({
      where: { schoolId: school.id, ...(termId ? { termId } : {}) },
      include: { items: true },
      take: 500,
    }),
  ]);

  const activeTerm = terms.find((t) => t.isActive);
  const targetTerm = termId ? terms.find((t) => t.id === termId) : activeTerm;

  const totalCharged = charges.reduce(
    (sum, c) => sum + c.items.reduce((s, i) => s + i.amount, 0),
    0,
  );
  const totalPaid = payments._sum.amount ?? 0;
  const totalExams = exams.length;
  const publishedExams = exams.filter((e) => e.status === "PUBLISHED").length;

  return (
    <>
      <PageHeader
        title="Term summary"
        description={targetTerm ? `${targetTerm.label} ${targetTerm.year}` : undefined}
      />

      {!activeTerm ? (
        <div className="p-6">
          <EmptyState
            icon={FileBarChart}
            title="No active term"
            description="Set an active term in Settings › Terms & sessions before generating a term summary."
          />
        </div>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <form method="get" className="flex items-center gap-2">
              <select name="term" className="form-select border-line text-xs" defaultValue={termId}>
                <option value="">Active term</option>
                {terms.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label} {t.year}
                  </option>
                ))}
              </select>
              <button type="submit" className={buttonStyles("secondary", "sm")}>
                View term
              </button>
            </form>
          </div>

          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Active learners" value={String(students)} hint="Students on roll" icon={Users} tone="brand" />
            <StatCard label="Classes" value={String(classes.length)} hint="Academic streams" icon={Wallet} tone="info" />
            {showResults ? (
              <StatCard label="Exams" value={String(totalExams)} hint={`${publishedExams} published`} icon={FileBarChart} tone="neutral" />
            ) : null}
            {showFinance ? (
              <StatCard label="Fees collected" value={formatKES(totalPaid, { compact: true })} hint={`${formatKES(totalCharged, { compact: true })} charged`} icon={Wallet} tone="success" />
            ) : null}
          </div>

          {showResults ? <SectionHeading title="Exams this term" className="mb-4" /> : null}
          {showResults ? (
          <Card className="p-0">
            <TableShell>
              <table className="table table-hover mb-0 text-left text-sm">
                <thead>
                  <tr>
                    <Th>Exam</Th>
                    <Th>Type</Th>
                    <Th>Status</Th>
                    <Th className="text-right">Max Marks</Th>
                  </tr>
                </thead>
                <tbody>
                  {exams.length ? (
                    exams.map((exam) => (
                      <tr key={exam.id} className="group hover:bg-canvas/50">
                        <Td>
                          <span className="block text-sm font-semibold text-ink group-hover:text-brand">
                            {exam.name}
                          </span>
                          <p className="text-xs text-muted">{exam.term?.label ?? ""} {exam.term?.year ?? ""}</p>
                        </Td>
                        <Td>
                          <span className="text-xs text-muted">{exam.type}</span>
                        </Td>
                        <Td>
                          <span className={`text-xs font-medium ${exam.status === "PUBLISHED" ? "text-success" : exam.status === "OPEN" ? "text-info" : "text-muted"}`}>
                            {exam.status.charAt(0) + exam.status.slice(1).toLowerCase()}
                          </span>
                        </Td>
                        <Td className="text-right tabular">
                          <span className="text-xs text-ink">{exam.maxMarks}</span>
                        </Td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={4} className="text-center text-xs text-muted py-8">
                        No exams recorded for this term.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </TableShell>
          </Card>
          ) : null}

          <div className="mt-4 flex items-center gap-2">
            <Button variant="ghost">
              <Printer className="size-4" /> Print summary
            </Button>
          </div>
        </>
      )}
    </>
  );
}
