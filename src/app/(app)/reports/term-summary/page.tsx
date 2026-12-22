import { FileBarChart, Users, Wallet } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool, } from "@/lib/data/school";
import { getFinanceSummary } from "@/lib/data/finance";
import { db } from "@/lib/db";
import { redirect } from "next/navigation";
import { can, requireModule } from "@/lib/rbac";
import { formatKES } from "@/lib/domain/format";
import { examStatusLabel } from "@/lib/domain/defaults";
import {
  Card,
  EmptyState,
  PageHeader,
  SectionHeading,
  StatCard,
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
  const termId = one(params.term);

  const terms = await db.term.findMany({
    where: { schoolId: school.id },
    orderBy: [{ year: "desc" }, { label: "asc" }],
  });
  const activeTerm = terms.find((t) => t.isActive);
  const targetTerm =
    (termId ? terms.find((term) => term.id === termId) : activeTerm) ??
    activeTerm ??
    terms[0] ??
    null;
  const effectiveTermId = targetTerm?.id ?? "";
  const termFilter = effectiveTermId ? { termId: effectiveTermId } : {};

  const [classes, students, scopedExams, financials] = await Promise.all([
    db.schoolClass.findMany({
      where: { schoolId: school.id },
      orderBy: [{ level: "asc" }, { name: "asc" }],
    }),
    db.student.count({ where: { schoolId: school.id, status: "ACTIVE" } }),
    db.exam.findMany({
      where: { schoolId: school.id, ...termFilter },
      orderBy: { createdAt: "desc" },
      include: { term: { select: { label: true, year: true } } },
      take: 50,
    }),
    showFinance
      ? getFinanceSummary(school.id, effectiveTermId || null)
      : Promise.resolve(null),
  ]);

  const totalCharged = financials?.totalCharged ?? 0;
  const totalPaid = financials?.totalPaid ?? 0;
  const totalRefunded = financials?.totalRefunded ?? 0;
  const outstanding = financials?.outstanding ?? 0;
  const collectionRate = totalCharged > 0 ? Math.round((totalPaid / totalCharged) * 100) : 0;
  const totalExams = scopedExams.length;
  const publishedExams = scopedExams.filter((e) => e.status === "PUBLISHED").length;
  const termLabel = targetTerm ? `${targetTerm.label} ${targetTerm.year}` : undefined;

  return (
    <>
      <div className="no-print">
        <PageHeader
          title="Term summary"
          description={termLabel}
          actions={targetTerm ? <PrintButton label="Print summary" /> : undefined}
        />

        {!targetTerm ? (
          <div className="p-6">
            <EmptyState
              icon={FileBarChart}
              title="No terms configured"
              description="Add a term in Settings › Terms & sessions before generating a term summary."
            />
          </div>
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-center gap-3">
              <form method="get" className="flex flex-wrap items-center gap-2">
                <select
                  name="term"
                  aria-label="Term"
                  className="form-select border-line text-xs"
                  defaultValue={termId}
                >
                  <option value="">Active / latest term</option>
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
              <StatCard
                label="Active learners"
                value={String(students)}
                hint="Students on roll"
                icon={Users}
                tone="brand"
              />
              <StatCard
                label="Classes"
                value={String(classes.length)}
                hint="Academic streams"
                icon={Wallet}
                tone="info"
              />
              {showResults ? (
                <StatCard
                  label="Exams"
                  value={String(totalExams)}
                  hint={`${publishedExams} published`}
                  icon={FileBarChart}
                  tone="neutral"
                />
              ) : null}
              {showFinance ? (
                <StatCard
                  label="Fees collected"
                  value={formatKES(totalPaid, { compact: true })}
                  hint={`${formatKES(totalCharged, { compact: true })} charged${
                    totalRefunded > 0
                      ? ` · ${formatKES(totalRefunded, { compact: true })} refunded`
                      : ""
                  }`}
                  icon={Wallet}
                  tone="success"
                />
              ) : null}
            </div>

            {showResults ? (
              <SectionHeading title="Exams this term" className="mb-4" />
            ) : null}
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
                      {scopedExams.length ? (
                        scopedExams.map((exam) => (
                          <tr key={exam.id} className="group hover:bg-canvas/50">
                            <Td>
                              <span className="block text-sm font-semibold text-ink group-hover:text-brand">
                                {exam.name}
                              </span>
                              <p className="text-xs text-muted">
                                {exam.term?.label ?? ""} {exam.term?.year ?? ""}
                              </p>
                            </Td>
                            <Td>
                              <span className="text-xs text-muted">{exam.type}</span>
                            </Td>
                            <Td>
                              <span
                                className={`text-xs font-medium ${
                                  exam.status === "PUBLISHED"
                                    ? "text-success"
                                    : exam.status === "OPEN"
                                      ? "text-info"
                                      : "text-muted"
                                }`}
                              >
                                {examStatusLabel(exam.status)}
                              </span>
                            </Td>
                            <Td className="text-right tabular">
                              <span className="text-xs text-ink">{exam.maxMarks}</span>
                            </Td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-xs text-muted">
                            No exams recorded for this term.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </TableShell>
              </Card>
            ) : null}
            {!showResults && showFinance ? (
              <Card className="p-5">
                <SectionHeading
                  title="Fee summary"
                  description="Finance totals for the selected term. Exam results are outside this role's view."
                />
                <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <StatCard label="Billed" value={formatKES(totalCharged, { compact: true })} />
                  <StatCard label="Received (net)" value={formatKES(totalPaid, { compact: true })} />
                  <StatCard label="Refunded" value={formatKES(totalRefunded, { compact: true })} />
                  <StatCard
                    label="Outstanding"
                    value={formatKES(outstanding, { compact: true })}
                    tone={outstanding > 0 ? "warning" : "neutral"}
                  />
                </div>
              </Card>
            ) : null}
            {!showFinance && showResults ? (
              <p className="mt-4 text-xs text-muted">
                Fee information is not shown for this role.
              </p>
            ) : null}
          </>
        )}
      </div>

      {targetTerm ? (
        <div className="print-only">
          <div className="sheet-wrap">
            <ReportSheet>
              <ReportHeader
                school={school}
                title="Term summary"
                subtitle={termLabel}
                details={[
                  { label: "Term", value: termLabel },
                  { label: "View", value: user.role === "PRINCIPAL" ? "School overview" : undefined },
                ]}
              />
              <ReportKpis
                items={[
                  { label: "Active learners", value: String(students), hint: "Students on roll" },
                  { label: "Classes", value: String(classes.length), hint: "Academic streams" },
                  ...(showResults
                    ? [
                        {
                          label: "Exams",
                          value: String(totalExams),
                          hint: `${publishedExams} published`,
                        },
                      ]
                    : []),
                  ...(showFinance
                    ? [
                        {
                          label: "Fees collected",
                          value: formatKES(totalPaid, { compact: true }),
                          hint: `${formatKES(totalCharged, { compact: true })} billed`,
                        },
                      ]
                    : []),
                ]}
              />

              {showFinance ? (
                <>
                  <h2 className="doc-section-title">Fee summary</h2>
                  <ReportKpis
                    items={[
                      { label: "Billed", value: formatKES(totalCharged) },
                      { label: "Received (net)", value: formatKES(totalPaid) },
                      { label: "Refunded", value: formatKES(totalRefunded) },
                      { label: "Outstanding", value: formatKES(outstanding) },
                      { label: "Collection rate", value: `${collectionRate}%` },
                    ]}
                  />
                </>
              ) : null}

              {showResults ? (
                <>
                  <h2 className="doc-section-title">Exams this term</h2>
                  {scopedExams.length ? (
                    <table className="doc-table">
                      <thead>
                        <tr>
                          <th>Exam</th>
                          <th>Type</th>
                          <th>Status</th>
                          <th className="num">Max marks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {scopedExams.map((exam) => (
                          <tr key={exam.id}>
                            <td>{exam.name}</td>
                            <td>{exam.type}</td>
                            <td>{examStatusLabel(exam.status)}</td>
                            <td className="num">{exam.maxMarks}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <p className="doc-empty">No exams recorded for this term.</p>
                  )}
                </>
              ) : null}

              <ReportFooter schoolName={school.name} />
            </ReportSheet>
          </div>
        </div>
      ) : null}
    </>
  );
}
