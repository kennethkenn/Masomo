export type LedgerType = "CHARGE" | "PAYMENT" | "REFUND" | "REVERSAL";

export interface LedgerAmount {
  type: LedgerType;
  amount: number;
  studentId?: string;
}

export interface LedgerTotals {
  /** Total amount billed after charge reversals. */
  charged: number;
  /** Gross receipts received (sum of PAYMENT entries). */
  grossPaid: number;
  /** Amounts refunded/reimbursed (sum of REFUND entries). */
  refunded: number;
  /** Net collections after refunds. */
  netPaid: number;
  /** Signed account balance: positive means the learner owes the school. */
  balance: number;
  /** Outstanding balance floored at zero for collection reporting. */
  outstanding: number;
}

/**
 * Summarises an append-only ledger. Refunds and charge reversals are compensating
 * entries: refunds reduce net collections, reversals reduce billed amounts.
 * Original charges and receipts are never edited or removed.
 */
export function summarizeLedger(entries: LedgerAmount[]): LedgerTotals {
  let charged = 0;
  let grossPaid = 0;
  let refunded = 0;

  for (const entry of entries) {
    if (entry.type === "CHARGE") charged += entry.amount;
    else if (entry.type === "REVERSAL") charged -= entry.amount;
    else if (entry.type === "PAYMENT") grossPaid += entry.amount;
    else if (entry.type === "REFUND") refunded += entry.amount;
  }

  const netPaid = grossPaid - refunded;
  const balance = charged - netPaid;

  return {
    charged,
    grossPaid,
    refunded,
    netPaid,
    balance,
    outstanding: Math.max(0, balance),
  };
}

export function ledgerSign(type: LedgerType) {
  if (type === "REVERSAL") return "-";
  return type === "CHARGE" || type === "REFUND" ? "+" : "-";
}

export function refundableAmount(paid: number, refunded: number) {
  return Math.max(0, paid - refunded);
}

export function reversalReference(sourceEntryId: string, date = new Date()) {
  const suffix = sourceEntryId
    .trim()
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(-8)
    .padStart(8, "0");
  return `REV-${date.getFullYear()}-${suffix}`;
}
