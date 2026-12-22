import "server-only";

import { db } from "@/lib/db";
import { summarizeLedger, type LedgerAmount } from "@/lib/domain/ledger";

export interface FinanceSummary {
  totalCharged: number;
  /** Net collections after refunds. */
  totalPaid: number;
  /** Gross receipts before refunds. */
  grossPaid: number;
  totalRefunded: number;
  outstanding: number;
  billedLearners: number;
}

/**
 * School-wide fee totals for a term (or all terms when termId is omitted).
 * Every figure is derived from the append-only ledger; shared by the dashboard,
 * finance workspace and reports so all surfaces stay aligned.
 */
export async function getFinanceSummary(
  schoolId: string,
  termId?: string | null,
): Promise<FinanceSummary> {
  const entries = await db.ledgerEntry.findMany({
    where: { schoolId, ...(termId ? { termId } : {}) },
    select: { type: true, amount: true, studentId: true },
  });
  const totals = summarizeLedger(entries);
  const netByStudent = new Map<string, number>();
  for (const entry of entries) {
    const delta = entry.type === "CHARGE" ? entry.amount : entry.type === "REVERSAL" ? -entry.amount : 0;
    if (delta === 0) continue;
    netByStudent.set(entry.studentId, (netByStudent.get(entry.studentId) ?? 0) + delta);
  }

  return {
    totalCharged: totals.charged,
    totalPaid: totals.netPaid,
    grossPaid: totals.grossPaid,
    totalRefunded: totals.refunded,
    outstanding: totals.outstanding,
    billedLearners: [...netByStudent.values()].filter((net) => net > 0).length,
  };
}

export interface OutstandingAccount {
  chargeId: string;
  studentId: string;
  studentName: string;
  admNo: string;
  className: string;
  termId: string;
  termName: string;
  charged: number;
  paid: number;
  refunded: number;
  balance: number;
}

/** Unsettled (student, term) accounts ordered by the largest balance first. */
export async function getOutstandingAccounts(
  schoolId: string,
  termId?: string | null,
  limit?: number,
): Promise<OutstandingAccount[]> {
  const where = { schoolId, ...(termId ? { termId } : {}) };
  const [charges, entries] = await Promise.all([
    db.charge.findMany({
      where,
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
        term: { select: { id: true, label: true, year: true } },
      },
    }),
    db.ledgerEntry.findMany({
      where,
      select: { studentId: true, termId: true, type: true, amount: true },
    }),
  ]);

  const entriesByAccount = new Map<string, LedgerAmount[]>();
  for (const entry of entries) {
    const key = `${entry.studentId}:${entry.termId}`;
    const bucket = entriesByAccount.get(key) ?? [];
    bucket.push(entry);
    entriesByAccount.set(key, bucket);
  }

  const rows = charges
    .map((charge) => {
      const totals = summarizeLedger(
        entriesByAccount.get(`${charge.studentId}:${charge.termId}`) ?? [],
      );
      return {
        chargeId: charge.id,
        studentId: charge.student.id,
        studentName: `${charge.student.firstName} ${charge.student.lastName}`,
        admNo: charge.student.admNo,
        className: charge.student.class?.name ?? "Unassigned",
        termId: charge.term.id,
        termName: `${charge.term.label} ${charge.term.year}`,
        charged: totals.charged,
        paid: totals.netPaid,
        refunded: totals.refunded,
        balance: totals.outstanding,
      };
    })
    .filter((row) => row.balance > 0)
    .sort((a, b) => b.balance - a.balance);

  return typeof limit === "number" ? rows.slice(0, limit) : rows;
}
