export type LedgerType = "CHARGE" | "PAYMENT" | "REFUND";

export interface LedgerAmount {
  type: LedgerType;
  amount: number;
  studentId?: string;
}

export interface LedgerTotals {
  /** Total amount billed (sum of CHARGE entries). */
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
 * Summarises an append-only ledger. Refunds are compensating entries and always
 * reduce net collections instead of editing or removing the original receipt.
 */
export function summarizeLedger(entries: LedgerAmount[]): LedgerTotals {
  let charged = 0;
  let grossPaid = 0;
  let refunded = 0;

  for (const entry of entries) {
    if (entry.type === "CHARGE") charged += entry.amount;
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
  return type === "CHARGE" || type === "REFUND" ? "+" : "-";
}

export function refundableAmount(paid: number, refunded: number) {
  return Math.max(0, paid - refunded);
}
