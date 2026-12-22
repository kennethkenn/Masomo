import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Receipt, Settings, Wallet } from "lucide-react";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { db } from "@/lib/db";
import { getFinanceSummary, getOutstandingAccounts } from "@/lib/data/finance";
import { can, moduleEnabled, requireModule } from "@/lib/rbac";
import { formatDate, formatDateTime, formatKES } from "@/lib/domain/format";
import { ledgerSign } from "@/lib/domain/ledger";
import {
  Alert,
  Badge,
  Card,
  EmptyState,
  MetricStrip,
  PageHeader,
  Select,
  TableShell,
  Td,
  Th,
  buttonStyles,
} from "@/components/ui";
import { RefundForm } from "./refund-form";
import { RemoveChargeForm } from "./remove-charge-form";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function one(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) || "";
}

const LEDGER_TONES: Record<string, "success" | "warning" | "info"> = {
  CHARGE: "info",
  PAYMENT: "success",
  REFUND: "warning",
  REVERSAL: "warning",
};

const LEDGER_LABELS: Record<string, string> = {
  CHARGE: "Charge",
  PAYMENT: "Payment",
  REFUND: "Refund",
  REVERSAL: "Reversal",
};

export default async function FinancePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const user = await requireCapability("finance.view");
  const school = await requireSchool();
  if (!requireModule(school.modules, "FINANCE")) redirect("/forbidden");
  const params = await searchParams;
  const canManage = can(user.role, "finance.manage");
  const isPrincipal = user.role === "PRINCIPAL";
  const rawError = one(params.error);
  const error = rawError === "1" ? one(params.message) || "The request could not be completed." : rawError;
  const notice = one(params.recorded)
    ? "Payment recorded and posted to the ledger."
    : one(params.refunded)
      ? "Reimbursement posted as a compensating ledger entry."
      : one(params.billed)
        ? "Individual charge added to the learner's ledger."
        : one(params.removed)
          ? "Charge removed. A compensating reversal was posted and the charge was deleted."
          : null;

  const terms = await db.term.findMany({
    where: { schoolId: school.id },
    orderBy: [{ year: "desc" }, { label: "asc" }],
    select: { id: true, label: true, year: true, isActive: true },
  });
  const activeTerm = terms.find((term) => term.isActive);
  const requestedTerm = one(params.term);
  const selectedTerm =
    requestedTerm === "all"
      ? null
      : (requestedTerm
          ? terms.find((term) => term.id === requestedTerm)
          : activeTerm) ?? activeTerm ?? null;
  const selectedTermId = requestedTerm === "all" ? "all" : selectedTerm?.id ?? "all";
  const termFilter = selectedTermId === "all" ? {} : { termId: selectedTermId };
  const termLabel = selectedTerm ? `${selectedTerm.label} ${selectedTerm.year}` : "All terms";

  const [summary, ledgerEntries, recentPayments, activeStudents, outstandingAccounts] =
    await Promise.all([
      getFinanceSummary(school.id, selectedTermId === "all" ? null : selectedTermId),
      db.ledgerEntry.findMany({
        where: { schoolId: school.id, ...termFilter },
        orderBy: [{ createdAt: "desc" }],
        include: {
          student: {
            select: {
              id: true,
              admNo: true,
              firstName: true,
              lastName: true,
              class: { select: { name: true } },
            },
          },
          term: { select: { label: true, year: true } },
          recordedBy: { select: { name: true } },
        },
      }),
      db.payment.findMany({
        where: { schoolId: school.id, ...termFilter },
        orderBy: [{ paidAt: "desc" }],
        take: 10,
        include: {
          student: {
            select: { firstName: true, lastName: true, admNo: true },
          },
          term: { select: { label: true, year: true } },
          recordedBy: { select: { name: true } },
          ledgerEntries: { where: { type: "REFUND" }, select: { amount: true } },
        },
      }),
      db.student.count({ where: { schoolId: school.id, status: "ACTIVE" } }),
      isPrincipal
        ? Promise.resolve([])
        : getOutstandingAccounts(
            school.id,
            selectedTermId === "all" ? null : selectedTermId,
          ),
    ]);

  const classSummaryMap = new Map<
    string,
    { className: string; learners: Set<string>; charged: number; grossPaid: number; refunded: number }
  >();
  for (const entry of ledgerEntries) {
    const className = entry.student.class?.name ?? "Unassigned";
    const bucket =
      classSummaryMap.get(className) ??
      { className, learners: new Set<string>(), charged: 0, grossPaid: 0, refunded: 0 };
    bucket.learners.add(entry.studentId);
    if (entry.type === "CHARGE") bucket.charged += entry.amount;
    else if (entry.type === "REVERSAL") bucket.charged -= entry.amount;
    else if (entry.type === "PAYMENT") bucket.grossPaid += entry.amount;
    else if (entry.type === "REFUND") bucket.refunded += entry.amount;
    classSummaryMap.set(className, bucket);
  }
  const classSummary = [...classSummaryMap.values()]
    .map((bucket) => {
      const paid = Math.max(0, bucket.grossPaid - bucket.refunded);
      return {
        className: bucket.className,
        learners: bucket.learners.size,
        charged: bucket.charged,
        paid,
        refunded: bucket.refunded,
        outstanding: Math.max(0, bucket.charged - paid),
      };
    })
    .sort((a, b) => b.charged - a.charged);

  const collectionRate =
    summary.totalCharged > 0
      ? Math.round((summary.totalPaid / summary.totalCharged) * 100)
      : 0;
  const recentLedger = ledgerEntries.slice(0, 25);
  const returnTerm = selectedTermId;

  return (
    <>
      <PageHeader
        title="Finance"
        description={
          isPrincipal
            ? `Fee oversight · ${termLabel}`
            : `Billing and collections · ${termLabel}`
        }
        actions={
          <>
            {can(user.role, "reports.finance") &&
            moduleEnabled(school.modules, "REPORTS") ? (
              <Link href="/reports/fee-statement" className={buttonStyles("ghost")}>
                Fee statements
              </Link>
            ) : null}
            {canManage ? (
              <>
                <Link href="/finance/bill" className={buttonStyles("secondary")}>
                  <Receipt className="size-3.5" /> Bill learner
                </Link>
                <Link href="/finance/structure" className={buttonStyles("secondary")}>
                  <Settings className="size-3.5" /> Fee structures
                </Link>
                <Link href="/finance/collect" className={buttonStyles("primary")}>
                  <Wallet className="size-3.5" /> Collect payment
                </Link>
              </>
            ) : null}
          </>
        }
      />

      {notice ? (
        <div className="mb-4">
          <Alert tone="success">{notice}</Alert>
        </div>
      ) : null}
      {error ? (
        <div className="mb-4">
          <Alert tone="danger">{error}</Alert>
        </div>
      ) : null}

      <form method="get" className="mb-5 flex flex-wrap items-center gap-2">
        <Select
          name="term"
          defaultValue={selectedTermId}
          aria-label="Term"
          className="w-auto min-w-44"
        >
          <option value="all">All terms</option>
          {terms.map((term) => (
            <option key={term.id} value={term.id}>
              {term.label} {term.year}
              {term.isActive ? " (current)" : ""}
            </option>
          ))}
        </Select>
        <button type="submit" className={buttonStyles("secondary", "sm")}>
          Show
        </button>
      </form>

      <MetricStrip
        className="mb-5"
        items={[
          { label: "Billed", value: formatKES(summary.totalCharged, { compact: true }) },
          {
            label: "Received",
            value: formatKES(summary.totalPaid, { compact: true }),
            hint:
              summary.totalRefunded > 0
                ? `after ${formatKES(summary.totalRefunded, { compact: true })} refunded`
                : undefined,
          },
          {
            label: "Outstanding",
            value: formatKES(summary.outstanding, { compact: true }),
            tone: summary.outstanding > 0 ? "warning" : "default",
          },
          isPrincipal
            ? {
                label: "Collection rate",
                value: `${collectionRate}%`,
                hint: `${summary.billedLearners} learners billed`,
              }
            : {
                label: "Learners billed",
                value: String(summary.billedLearners),
                hint: `of ${activeStudents} active`,
              },
        ]}
      />

      <div className="space-y-5">
        {isPrincipal ? (
          <>
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                <div>
                  <h2 className="text-sm font-semibold text-ink">Collections by class</h2>
                  <p className="mt-0.5 text-xs text-muted">
                    Fee performance overview for {termLabel.toLowerCase()}.
                  </p>
                </div>
                <Link
                  href="/reports/fee-statement"
                  className="text-xs font-medium text-muted hover:text-ink"
                >
                  Fee statements
                </Link>
              </div>
              {classSummary.length ? (
                <TableShell>
                  <table className="table mb-0">
                    <thead>
                      <tr>
                        <Th>Class</Th>
                        <Th className="text-right">Learners</Th>
                        <Th className="text-right">Billed</Th>
                        <Th className="text-right">Received</Th>
                        <Th className="text-right">Outstanding</Th>
                        <Th className="text-right">Rate</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {classSummary.map((row) => (
                        <tr key={row.className}>
                          <Td>
                            <span className="text-[13px] font-medium text-ink">{row.className}</span>
                          </Td>
                          <Td className="text-right">
                            <span className="tabular text-[13px] text-muted">{row.learners}</span>
                          </Td>
                          <Td className="text-right">
                            <span className="tabular text-[13px] text-ink">
                              {formatKES(row.charged)}
                            </span>
                          </Td>
                          <Td className="text-right">
                            <span className="tabular text-[13px] text-muted">
                              {formatKES(row.paid)}
                            </span>
                          </Td>
                          <Td className="text-right">
                            <Badge tone={row.outstanding > 0 ? "warning" : "success"}>
                              {row.outstanding > 0 ? formatKES(row.outstanding) : "Cleared"}
                            </Badge>
                          </Td>
                          <Td className="text-right">
                            <span className="tabular text-[13px] font-semibold text-ink">
                              {row.charged > 0
                                ? `${Math.round((row.paid / row.charged) * 100)}%`
                                : "—"}
                            </span>
                          </Td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableShell>
              ) : (
                <div className="p-5">
                  <EmptyState
                    icon={Wallet}
                    title="No fee charges yet"
                    description="Configure a fee structure by class and term, or bill an individual learner."
                    action={
                      canManage ? (
                        <Link href="/finance/structure" className={buttonStyles("primary", "sm")}>
                          Set up fee structures
                        </Link>
                      ) : null
                    }
                  />
                </div>
              )}
            </Card>

            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                <h2 className="text-sm font-semibold text-ink">Recent payments</h2>
                <span className="text-xs text-muted">Latest receipts</span>
              </div>
              {recentPayments.length ? (
                <TableShell>
                  <table className="table mb-0">
                    <thead>
                      <tr>
                        <Th>Receipt</Th>
                        <Th>Learner</Th>
                        <Th>Term</Th>
                        <Th>Method</Th>
                        <Th className="text-right">Amount</Th>
                        <Th>Date</Th>
                        <Th className="text-right">Reimburse</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentPayments.map((payment) => {
                        const refunded = payment.ledgerEntries.reduce(
                          (sum, entry) => sum + entry.amount,
                          0,
                        );
                        const refundable = Math.max(0, payment.amount - refunded);
                        return (
                          <tr key={payment.id}>
                            <Td>
                              <span className="font-mono text-xs text-ink">{payment.receiptNo}</span>
                            </Td>
                            <Td>
                              <span className="text-[13px] text-ink">
                                {payment.student.firstName} {payment.student.lastName}
                              </span>
                              <span className="block font-mono text-xs text-muted">
                                {payment.student.admNo}
                              </span>
                            </Td>
                            <Td>
                              <span className="text-xs text-muted">
                                {payment.term.label} {payment.term.year}
                              </span>
                            </Td>
                            <Td>
                              <Badge tone="neutral">{payment.method}</Badge>
                            </Td>
                            <Td className="text-right">
                              <span className="tabular text-[13px] font-semibold text-ink">
                                {formatKES(payment.amount)}
                              </span>
                              {refunded > 0 ? (
                                <span className="block text-[11px] text-amber-700 dark:text-amber-400">
                                  {formatKES(refunded)} refunded
                                </span>
                              ) : null}
                            </Td>
                            <Td>
                              <span className="text-xs text-muted">{formatDate(payment.paidAt)}</span>
                            </Td>
                            <Td className="text-right">
                              {canManage ? (
                                <RefundForm
                                  paymentId={payment.id}
                                  receiptNo={payment.receiptNo}
                                  refundable={refundable}
                                  returnTerm={returnTerm}
                                />
                              ) : (
                                <span className="text-xs text-muted">—</span>
                              )}
                            </Td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </TableShell>
              ) : (
                <p className="px-5 py-6 text-xs text-muted">
                  No payments recorded for this selection.
                </p>
              )}
            </Card>
          </>
        ) : (
          <>
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                <div>
                  <h2 className="text-sm font-semibold text-ink">Outstanding accounts</h2>
                  <p className="mt-0.5 text-xs text-muted">
                    Follow up on unpaid balances for {termLabel.toLowerCase()}.
                  </p>
                </div>
                <span className="shrink-0 text-xs text-muted">
                  {outstandingAccounts.length} account
                  {outstandingAccounts.length === 1 ? "" : "s"}
                </span>
              </div>
              {outstandingAccounts.length ? (
                <TableShell>
                  <table className="table mb-0">
                    <thead>
                      <tr>
                        <Th>Learner</Th>
                        <Th>Class</Th>
                        <Th>Term</Th>
                        <Th className="text-right">Charged</Th>
                        <Th className="text-right">Paid</Th>
                        <Th className="text-right">Balance</Th>
                        <Th className="text-right">Actions</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {outstandingAccounts.map((account) => (
                        <tr key={account.chargeId}>
                          <Td>
                            <Link
                              href={`/students/${account.studentId}`}
                              className="block hover:text-brand"
                            >
                              <span className="block text-[13px] font-medium text-ink">
                                {account.studentName}
                              </span>
                              <span className="block font-mono text-xs text-muted">
                                {account.admNo}
                              </span>
                            </Link>
                          </Td>
                          <Td>
                            <span className="text-xs text-muted">{account.className}</span>
                          </Td>
                          <Td>
                            <span className="text-xs text-muted">{account.termName}</span>
                          </Td>
                          <Td className="text-right">
                            <span className="tabular text-[13px] text-ink">
                              {formatKES(account.charged)}
                            </span>
                          </Td>
                          <Td className="text-right">
                            <span className="tabular text-[13px] text-muted">
                              {formatKES(account.paid)}
                            </span>
                            {account.refunded > 0 ? (
                              <span className="block text-[11px] text-amber-700 dark:text-amber-400">
                                {formatKES(account.refunded)} refunded
                              </span>
                            ) : null}
                          </Td>
                          <Td className="text-right">
                            <Badge tone="warning">{formatKES(account.balance)}</Badge>
                          </Td>
                          <Td className="text-right">
                            <div className="flex items-center justify-end gap-3">
                              {canManage && account.paid === 0 && account.refunded === 0 ? (
                                <RemoveChargeForm
                                  chargeId={account.chargeId}
                                  amount={account.charged}
                                  termLabel={account.termName}
                                />
                              ) : null}
                              <Link
                                href={`/students/${account.studentId}`}
                                className="inline-flex items-center gap-1 text-xs font-medium text-muted hover:text-ink"
                              >
                                Statement <ArrowRight className="size-3" />
                              </Link>
                            </div>
                          </Td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </TableShell>
              ) : (
                <div className="p-5">
                  <EmptyState
                    icon={Wallet}
                    title="No outstanding accounts"
                    description="Every billed learner is settled for this selection."
                  />
                </div>
              )}
            </Card>

            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
                <h2 className="text-sm font-semibold text-ink">Recent receipts</h2>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                  <Receipt className="size-3.5" /> Latest collections
                </span>
              </div>
              {recentPayments.length ? (
                <TableShell>
                  <table className="table mb-0">
                    <thead>
                      <tr>
                        <Th>Receipt</Th>
                        <Th>Learner</Th>
                        <Th>Term</Th>
                        <Th>Method</Th>
                        <Th className="text-right">Amount</Th>
                        <Th>Date</Th>
                        <Th>Recorded by</Th>
                        <Th className="text-right">Reimburse</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentPayments.map((payment) => {
                        const refunded = payment.ledgerEntries.reduce(
                          (sum, entry) => sum + entry.amount,
                          0,
                        );
                        const refundable = Math.max(0, payment.amount - refunded);
                        return (
                          <tr key={payment.id}>
                            <Td>
                              <span className="font-mono text-xs text-ink">
                                {payment.receiptNo}
                              </span>
                              {payment.reference ? (
                                <span className="block font-mono text-[11px] text-muted">
                                  Ref {payment.reference}
                                </span>
                              ) : null}
                            </Td>
                            <Td>
                              <span className="text-[13px] text-ink">
                                {payment.student.firstName} {payment.student.lastName}
                              </span>
                              <span className="block font-mono text-xs text-muted">
                                {payment.student.admNo}
                              </span>
                            </Td>
                            <Td>
                              <span className="text-xs text-muted">
                                {payment.term.label} {payment.term.year}
                              </span>
                            </Td>
                            <Td>
                              <Badge tone="neutral">{payment.method}</Badge>
                            </Td>
                            <Td className="text-right">
                              <span className="tabular text-[13px] font-semibold text-ink">
                                {formatKES(payment.amount)}
                              </span>
                              {refunded > 0 ? (
                                <span className="block text-[11px] text-amber-700 dark:text-amber-400">
                                  {formatKES(refunded)} refunded
                                </span>
                              ) : null}
                            </Td>
                            <Td>
                              <span className="text-xs text-muted">
                                {formatDate(payment.paidAt)}
                              </span>
                            </Td>
                            <Td>
                              <span className="text-xs text-muted">
                                {payment.recordedBy?.name ?? "—"}
                              </span>
                            </Td>
                            <Td className="text-right">
                              {canManage ? (
                                <RefundForm
                                  paymentId={payment.id}
                                  receiptNo={payment.receiptNo}
                                  refundable={refundable}
                                  returnTerm={returnTerm}
                                />
                              ) : (
                                <span className="text-xs text-muted">—</span>
                              )}
                            </Td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </TableShell>
              ) : (
                <p className="px-5 py-6 text-xs text-muted">
                  No payments recorded for this selection.
                </p>
              )}
            </Card>
          </>
        )}

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-ink">Immutable ledger activity</h2>
              <p className="mt-0.5 text-xs text-muted">
                Append-only entries for {termLabel.toLowerCase()}. Refunds and charge removals are posted as
                compensating entries; original charges and receipts are never edited or deleted.
              </p>
            </div>
            <span className="shrink-0 text-xs text-muted">Latest {recentLedger.length}</span>
          </div>
          {recentLedger.length ? (
            <TableShell>
              <table className="table mb-0">
                <thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Type</Th>
                    <Th>Learner</Th>
                    <Th>Term</Th>
                    <Th>Details</Th>
                    <Th className="text-right">Account impact</Th>
                    <Th>Recorded by</Th>
                  </tr>
                </thead>
                <tbody>
                  {recentLedger.map((entry) => (
                    <tr key={entry.id}>
                      <Td>
                        <span className="text-xs text-muted">{formatDateTime(entry.createdAt)}</span>
                      </Td>
                      <Td>
                        <Badge tone={LEDGER_TONES[entry.type] ?? "neutral"}>
                          {LEDGER_LABELS[entry.type] ?? entry.type}
                        </Badge>
                      </Td>
                      <Td>
                        <Link
                          href={`/students/${entry.student.id}`}
                          className="text-[13px] text-ink hover:text-brand"
                        >
                          {entry.student.firstName} {entry.student.lastName}
                        </Link>
                        <span className="block font-mono text-[11px] text-muted">
                          {entry.student.admNo}
                        </span>
                      </Td>
                      <Td>
                        <span className="text-xs text-muted">
                          {entry.term.label} {entry.term.year}
                        </span>
                      </Td>
                      <Td>
                        <span className="text-xs text-ink">{entry.description || "—"}</span>
                        {entry.receiptNo || entry.reference ? (
                          <span className="block font-mono text-[11px] text-muted">
                            {[entry.receiptNo, entry.reference].filter(Boolean).join(" · ")}
                          </span>
                        ) : null}
                      </Td>
                      <Td className="text-right">
                        <span
                          className={`tabular text-[13px] font-semibold ${
                            entry.type === "PAYMENT"
                              ? "text-success"
                              : entry.type === "REFUND"
                                ? "text-amber-700 dark:text-amber-400"
                                : "text-ink"
                          }`}
                        >
                          {ledgerSign(entry.type)}KES {entry.amount.toLocaleString("en-KE")}
                        </span>
                      </Td>
                      <Td>
                        <span className="text-xs text-muted">
                          {entry.recordedBy?.name ?? "System"}
                        </span>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableShell>
          ) : (
            <p className="px-5 py-6 text-xs text-muted">
              No ledger entries for this selection yet.
            </p>
          )}
        </Card>
      </div>
    </>
  );
}
