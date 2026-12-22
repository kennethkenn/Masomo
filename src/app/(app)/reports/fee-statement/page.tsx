import Link from "next/link";
import { redirect } from "next/navigation";
import { Wallet } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { requireModule } from "@/lib/rbac";
import { formatDate, formatKES } from "@/lib/domain/format";
import { summarizeLedger } from "@/lib/domain/ledger";
import {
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

export default async function FeeStatementPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  await requireCapability("reports.finance");
  const school = await requireSchool();
  if (!requireModule(school.modules, "REPORTS")) redirect("/forbidden");
  const params = await searchParams;
  const classId = one(params.class);
  const requestedTerm = one(params.term);
  const requestedStudent = one(params.student);

  const [terms, classes] = await Promise.all([
    db.term.findMany({
      where: { schoolId: school.id },
      orderBy: [{ year: "desc" }, { label: "asc" }],
    }),
    db.schoolClass.findMany({
      where: { schoolId: school.id },
      orderBy: [{ level: "asc" }, { name: "asc" }],
    }),
  ]);

  const activeTerm = terms.find((term) => term.isActive);
  const selectedTermId =
    requestedTerm === "all"
      ? "all"
      : requestedTerm && terms.some((term) => term.id === requestedTerm)
        ? requestedTerm
        : (activeTerm?.id ?? terms[0]?.id ?? "all");
  const effectiveTermId = selectedTermId === "all" ? "" : selectedTermId;
  const targetTerm = terms.find((term) => term.id === effectiveTermId) ?? null;
  const targetTermLabel = targetTerm ? `${targetTerm.label} ${targetTerm.year}` : "All terms";
  const selectedClass = classes.find((klass) => klass.id === classId) ?? null;
  const classLabel = selectedClass?.name ?? "All classes";

  const [students, selectedStudent] = await Promise.all([
    db.student.findMany({
      where: {
        schoolId: school.id,
        status: "ACTIVE",
        ...(classId && selectedClass ? { classId } : {}),
      },
      orderBy: [{ class: { level: "asc" } }, { lastName: "asc" }, { firstName: "asc" }],
      include: {
        class: { select: { id: true, name: true } },
        ledgerEntries: {
          where: { schoolId: school.id, ...(effectiveTermId ? { termId: effectiveTermId } : {}) },
          select: { type: true, amount: true, studentId: true },
        },
      },
      take: 500,
    }),
    requestedStudent
      ? db.student.findFirst({
          where: { id: requestedStudent, schoolId: school.id },
          include: {
            class: { select: { id: true, name: true } },
            ledgerEntries: {
              where: { schoolId: school.id, ...(effectiveTermId ? { termId: effectiveTermId } : {}) },
              orderBy: { createdAt: "asc" },
              select: {
                id: true,
                type: true,
                amount: true,
                description: true,
                receiptNo: true,
                reference: true,
                createdAt: true,
                term: { select: { label: true, year: true } },
              },
            },
          },
        })
      : Promise.resolve(null),
  ]);

  const statements = students.map((student) => {
    const totals = summarizeLedger(student.ledgerEntries);
    return {
      student,
      charged: totals.charged,
      paid: totals.netPaid,
      refunded: totals.refunded,
      balance: totals.balance,
    };
  });
  const totalCharged = statements.reduce((sum, row) => sum + row.charged, 0);
  const totalPaid = statements.reduce((sum, row) => sum + row.paid, 0);
  const totalRefunded = statements.reduce((sum, row) => sum + row.refunded, 0);
  const totalBalance = totalCharged - totalPaid;
  const collectionRate = totalCharged > 0 ? Math.round((totalPaid / totalCharged) * 100) : 0;

  const selectedTotals = selectedStudent
    ? summarizeLedger(selectedStudent.ledgerEntries)
    : null;
  const selectedStudentName = selectedStudent
    ? `${selectedStudent.firstName} ${selectedStudent.lastName}`
    : "";
  const selectedClassLabel = selectedStudent?.class?.name ?? "Unassigned";
  const learnerOptions =
    selectedStudent && !students.some((student) => student.id === selectedStudent.id)
      ? [
          {
            id: selectedStudent.id,
            admNo: selectedStudent.admNo,
            firstName: selectedStudent.firstName,
            lastName: selectedStudent.lastName,
          },
          ...students,
        ]
      : students;
  const filterQuery = new URLSearchParams();
  if (classId) filterQuery.set("class", classId);
  if (selectedTermId) filterQuery.set("term", selectedTermId);
  const allStatementsHref = `/reports/fee-statement${
    filterQuery.toString() ? `?${filterQuery.toString()}` : ""
  }`;
  const statementHref = (studentId: string) => {
    const query = new URLSearchParams(filterQuery);
    query.set("student", studentId);
    return `/reports/fee-statement?${query.toString()}`;
  };

  return (
    <>
      <div className="no-print">
        <PageHeader
          title={selectedStudent ? "Individual fee statement" : "Fee statements"}
          description={
            selectedStudent
              ? `${selectedStudentName} · ${selectedClassLabel} · ${targetTermLabel}`
              : `${classLabel} · ${targetTermLabel}`
          }
          actions={
            selectedStudent ? (
              <div className="flex flex-wrap items-center gap-2">
                <Link href={allStatementsHref} className={buttonStyles("secondary", "sm")}>
                  All statements
                </Link>
                <PrintButton label="Print statement" />
              </div>
            ) : statements.length > 0 ? (
              <PrintButton label="Print statements" />
            ) : undefined
          }
        />

        {terms.length === 0 ? (
          <div className="mb-4">
            <EmptyState
              icon={Wallet}
              title="No terms configured"
              description="Add a term before generating fee statements."
              action={
                <Link href="/terms/new" className={buttonStyles("primary", "sm")}>
                  Add term
                </Link>
              }
            />
          </div>
        ) : null}

        <div className="mb-6 flex flex-wrap items-center gap-3">
          <form method="get" className="flex flex-wrap items-center gap-2">
            <select
              name="class"
              aria-label="Class"
              className="form-select border-line text-xs"
              defaultValue={classId}
            >
              <option value="">All classes</option>
              {classes.map((klass) => (
                <option key={klass.id} value={klass.id}>
                  {klass.name}
                </option>
              ))}
            </select>
            <select
              name="term"
              aria-label="Term"
              className="form-select border-line text-xs"
              defaultValue={selectedTermId}
            >
              <option value="all">All terms</option>
              {terms.map((term) => (
                <option key={term.id} value={term.id}>
                  {term.label} {term.year}
                  {term.isActive ? " (current)" : ""}
                </option>
              ))}
            </select>
            <select
              name="student"
              aria-label="Learner"
              className="form-select border-line text-xs"
              defaultValue={selectedStudent?.id ?? ""}
            >
              <option value="">All learners</option>
              {learnerOptions.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.lastName}, {student.firstName} · {student.admNo}
                </option>
              ))}
            </select>
            <button type="submit" className={buttonStyles("secondary", "sm")}>
              Filter
            </button>
          </form>
        </div>

        {selectedStudent && selectedTotals ? (
          <Card className="p-0">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-5 py-4">
              <div>
                <p className="text-sm font-semibold text-ink">{selectedStudentName}</p>
                <p className="mt-0.5 text-xs text-muted">
                  {selectedStudent.admNo} · {selectedClassLabel} · Guardian:{" "}
                  {selectedStudent.guardianName || "Not recorded"}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-bold uppercase text-muted">Balance</p>
                <p
                  className={`tabular mt-0.5 text-lg font-semibold ${
                    selectedTotals.balance > 0 ? "text-danger" : "text-success"
                  }`}
                >
                  {formatKES(selectedTotals.balance)}
                </p>
                <Badge tone={selectedTotals.balance > 0 ? "warning" : "success"}>
                  {selectedTotals.balance > 0 ? "Outstanding" : "Fully settled"}
                </Badge>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-px border-b border-line bg-line sm:grid-cols-4">
              {[
                ["Charged", formatKES(selectedTotals.charged)],
                ["Paid (net)", formatKES(selectedTotals.netPaid)],
                ["Refunded", formatKES(selectedTotals.refunded)],
                ["Balance", formatKES(selectedTotals.balance)],
              ].map(([label, value]) => (
                <div key={label} className="bg-[var(--color-surface)] p-3.5">
                  <p className="text-xs font-bold uppercase text-muted">{label}</p>
                  <p className="tabular mt-1 text-sm font-semibold text-ink">{value}</p>
                </div>
              ))}
            </div>
            <TableShell>
              <table className="table table-hover mb-0 text-left text-sm">
                <thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Description</Th>
                    <Th>Reference</Th>
                    <Th className="text-right">Charged</Th>
                    <Th className="text-right">Paid</Th>
                    <Th className="text-right">Refunded</Th>
                  </tr>
                </thead>
                <tbody>
                  {selectedStudent.ledgerEntries.length ? (
                    selectedStudent.ledgerEntries.map((entry) => (
                      <tr key={entry.id} className="align-top">
                        <Td>
                          <span className="whitespace-nowrap text-xs text-muted">
                            {formatDate(entry.createdAt)}
                          </span>
                        </Td>
                        <Td>
                          <p className="text-sm font-medium text-ink">
                            {entry.description ||
                              (entry.type === "CHARGE"
                                ? "Fee charge"
                                : entry.type === "PAYMENT"
                                  ? "Fee payment"
                                  : entry.type === "REVERSAL"
                                    ? "Charge reversal"
                                    : "Refund")}
                          </p>
                          <p className="text-xs text-muted">
                            {entry.term.label} {entry.term.year}
                          </p>
                        </Td>
                        <Td>
                          <span className="text-xs text-muted">
                            {entry.receiptNo || entry.reference || "—"}
                          </span>
                        </Td>
                        <Td className="text-right tabular">
                          {entry.type === "CHARGE"
                          ? formatKES(entry.amount)
                          : entry.type === "REVERSAL"
                            ? `-${formatKES(entry.amount)}`
                            : "—"}
                        </Td>
                        <Td className="text-right tabular">
                          {entry.type === "PAYMENT" ? formatKES(entry.amount) : "—"}
                        </Td>
                        <Td className="text-right tabular">
                          {entry.type === "REFUND" ? formatKES(entry.amount) : "—"}
                        </Td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs text-muted">
                        No ledger entries recorded for the selected term.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </TableShell>
          </Card>
        ) : (
          <Card className="p-0">
            <TableShell>
              <table className="table table-hover mb-0 text-left text-sm">
                <thead>
                  <tr>
                    <Th>Learner</Th>
                    <Th>Class</Th>
                    <Th className="text-right">Charged</Th>
                    <Th className="text-right">Paid (net)</Th>
                    <Th className="text-right">Refunded</Th>
                    <Th className="text-right">Balance</Th>
                    <Th className="text-right">Statement</Th>
                  </tr>
                </thead>
                <tbody>
                  {statements.length ? (
                    statements.map(({ student, charged, paid, refunded, balance }) => (
                      <tr key={student.id} className="group hover:bg-canvas/50">
                        <Td>
                          <Link
                            href={`/students/${student.id}`}
                            className="block text-sm font-medium text-ink group-hover:text-brand"
                          >
                            {student.firstName} {student.lastName}
                          </Link>
                          <p className="text-xs text-muted">{student.admNo}</p>
                        </Td>
                        <Td>
                          <span className="text-xs text-muted">
                            {student.class?.name ?? "Unassigned"}
                          </span>
                        </Td>
                        <Td className="text-right tabular">
                          <span className="text-sm font-semibold text-ink">
                            {formatKES(charged)}
                          </span>
                        </Td>
                        <Td className="text-right tabular">
                          <span className="text-sm font-semibold text-ink">{formatKES(paid)}</span>
                        </Td>
                        <Td className="text-right tabular">
                          <span className="text-sm text-muted">{formatKES(refunded)}</span>
                        </Td>
                        <Td className="text-right tabular">
                          <span
                            className={`text-sm font-semibold ${
                              balance > 0 ? "text-danger" : "text-success"
                            }`}
                          >
                            {formatKES(balance)}
                          </span>
                        </Td>
                        <Td className="text-right">
                          <Link
                            href={statementHref(student.id)}
                            className="text-xs font-semibold text-brand hover:underline"
                          >
                            Individual
                          </Link>
                        </Td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-xs text-muted">
                        No learners found for the selected class and term.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </TableShell>
          </Card>
        )}
      </div>

      {selectedStudent && selectedTotals ? (
        <div className="print-only">
          <div className="sheet-wrap">
            <ReportSheet>
              <ReportHeader
                school={school}
                title="Individual fee statement"
                subtitle={`${selectedStudentName} · ${selectedClassLabel}`}
                details={[
                  { label: "Adm No", value: selectedStudent.admNo },
                  { label: "Class", value: selectedClassLabel },
                  { label: "Term", value: targetTermLabel },
                  { label: "Guardian", value: selectedStudent.guardianName || undefined },
                ]}
              />
              <ReportKpis
                items={[
                  { label: "Billed", value: formatKES(selectedTotals.charged) },
                  {
                    label: "Received",
                    value: formatKES(selectedTotals.netPaid),
                    hint:
                      selectedTotals.refunded > 0
                        ? `after ${formatKES(selectedTotals.refunded)} refunded`
                        : undefined,
                  },
                  { label: "Refunded", value: formatKES(selectedTotals.refunded) },
                  {
                    label: "Balance",
                    value: formatKES(selectedTotals.balance),
                    hint: selectedTotals.balance > 0 ? "Outstanding" : "Fully settled",
                  },
                ]}
              />
              <table className="doc-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Description</th>
                    <th>Reference</th>
                    <th className="num">Charged</th>
                    <th className="num">Paid</th>
                    <th className="num">Refunded</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedStudent.ledgerEntries.length ? (
                    selectedStudent.ledgerEntries.map((entry) => (
                      <tr key={entry.id}>
                        <td>{formatDate(entry.createdAt)}</td>
                        <td>
                          {entry.description ||
                            (entry.type === "CHARGE"
                              ? "Fee charge"
                              : entry.type === "PAYMENT"
                                ? "Fee payment"
                                : entry.type === "REVERSAL"
                                  ? "Charge reversal"
                                  : "Refund")}
                          <span className="doc-sub">
                            {entry.term.label} {entry.term.year}
                          </span>
                        </td>
                        <td>{entry.receiptNo || entry.reference || "—"}</td>
                        <td className="num">
                          {entry.type === "CHARGE"
                          ? formatKES(entry.amount)
                          : entry.type === "REVERSAL"
                            ? `-${formatKES(entry.amount)}`
                            : "—"}
                        </td>
                        <td className="num">
                          {entry.type === "PAYMENT" ? formatKES(entry.amount) : "—"}
                        </td>
                        <td className="num">
                          {entry.type === "REFUND" ? formatKES(entry.amount) : "—"}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="doc-empty">
                        No ledger entries recorded for the selected term.
                      </td>
                    </tr>
                  )}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3}>Total</td>
                    <td className="num">{formatKES(selectedTotals.charged)}</td>
                    <td className="num">{formatKES(selectedTotals.grossPaid)}</td>
                    <td className="num">{formatKES(selectedTotals.refunded)}</td>
                  </tr>
                </tfoot>
              </table>
              <p className="doc-note">
                Statement covers {targetTermLabel.toLowerCase()} and reflects ledger charges, payments
                and reimbursements recorded up to the generated date. Paid is net of refunds.
              </p>
              <ReportFooter schoolName={school.name} />
            </ReportSheet>
          </div>
        </div>
      ) : null}

      {!selectedStudent && statements.length > 0 ? (
        <div className="print-only">
          <div className="sheet-wrap">
            <ReportSheet>
              <ReportHeader
                school={school}
                title="Fee statement"
                subtitle={`${classLabel} · ${targetTermLabel}`}
                details={[
                  { label: "Class", value: classLabel },
                  { label: "Term", value: targetTermLabel },
                  { label: "Learners", value: String(statements.length) },
                ]}
              />
              <ReportKpis
                items={[
                  { label: "Billed", value: formatKES(totalCharged, { compact: true }) },
                  {
                    label: "Received",
                    value: formatKES(totalPaid, { compact: true }),
                    hint:
                      totalRefunded > 0
                        ? `after ${formatKES(totalRefunded, { compact: true })} refunded`
                        : undefined,
                  },
                  { label: "Refunded", value: formatKES(totalRefunded, { compact: true }) },
                  {
                    label: "Balance",
                    value: formatKES(totalBalance, { compact: true }),
                    hint: totalBalance > 0 ? "Outstanding" : "Fully settled",
                  },
                  { label: "Collection rate", value: `${collectionRate}%` },
                ]}
              />
              <table className="doc-table">
                <thead>
                  <tr>
                    <th>Adm No</th>
                    <th>Learner</th>
                    <th>Class</th>
                    <th className="num">Charged</th>
                    <th className="num">Paid (net)</th>
                    <th className="num">Refunded</th>
                    <th className="num">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {statements.map(({ student, charged, paid, refunded, balance }) => (
                    <tr key={student.id}>
                      <td>{student.admNo}</td>
                      <td>
                        {student.firstName} {student.lastName}
                      </td>
                      <td>{student.class?.name ?? "Unassigned"}</td>
                      <td className="num">{formatKES(charged)}</td>
                      <td className="num">{formatKES(paid)}</td>
                      <td className="num">{formatKES(refunded)}</td>
                      <td
                        className={`num ${
                          balance > 0 ? "doc-balance-due" : "doc-balance-clear"
                        }`}
                      >
                        {formatKES(balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3}>Total ({statements.length} learners)</td>
                    <td className="num">{formatKES(totalCharged)}</td>
                    <td className="num">{formatKES(totalPaid)}</td>
                    <td className="num">{formatKES(totalRefunded)}</td>
                    <td className="num">{formatKES(totalBalance)}</td>
                  </tr>
                </tfoot>
              </table>
              <p className="doc-note">
                Statement covers {targetTermLabel.toLowerCase()} and reflects ledger charges, payments
                and reimbursements recorded up to the generated date. Paid is net of refunds.
              </p>
              <ReportFooter schoolName={school.name} />
            </ReportSheet>
          </div>
        </div>
      ) : null}
    </>
  );
}
