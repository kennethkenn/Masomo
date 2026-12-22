import { describe, it, expect } from "vitest";
import {
  ledgerSign,
  refundableAmount,
  reversalReference,
  summarizeLedger,
} from "@/lib/domain/ledger";

describe("summarizeLedger", () => {
  it("returns zero totals for an empty ledger", () => {
    expect(summarizeLedger([])).toEqual({
      charged: 0,
      grossPaid: 0,
      refunded: 0,
      netPaid: 0,
      balance: 0,
      outstanding: 0,
    });
  });

  it("derives net collections and balance from append-only entries", () => {
    const totals = summarizeLedger([
      { type: "CHARGE", amount: 38_500 },
      { type: "PAYMENT", amount: 20_000 },
      { type: "PAYMENT", amount: 10_000 },
      { type: "REFUND", amount: 2_500 },
    ]);

    expect(totals.charged).toBe(38_500);
    expect(totals.grossPaid).toBe(30_000);
    expect(totals.refunded).toBe(2_500);
    expect(totals.netPaid).toBe(27_500);
    expect(totals.balance).toBe(11_000);
    expect(totals.outstanding).toBe(11_000);
  });

  it("deducts charge reversals from billed totals", () => {
    const totals = summarizeLedger([
      { type: "CHARGE", amount: 10_000 },
      { type: "REVERSAL", amount: 4_000 },
    ]);

    expect(totals.charged).toBe(6_000);
    expect(totals.balance).toBe(6_000);
    expect(totals.outstanding).toBe(6_000);
  });

  it("keeps a credit balance negative but floors outstanding at zero", () => {
    const totals = summarizeLedger([
      { type: "CHARGE", amount: 5_000 },
      { type: "PAYMENT", amount: 7_000 },
    ]);

    expect(totals.balance).toBe(-2_000);
    expect(totals.outstanding).toBe(0);
  });

  it("treats every refund as reducing net paid", () => {
    const totals = summarizeLedger([
      { type: "CHARGE", amount: 15_000 },
      { type: "PAYMENT", amount: 8_000 },
      { type: "REFUND", amount: 8_000 },
    ]);

    expect(totals.netPaid).toBe(0);
    expect(totals.balance).toBe(15_000);
  });
});

describe("refundableAmount", () => {
  it("tracks the remaining refundable portion of a receipt", () => {
    expect(refundableAmount(8_000, 0)).toBe(8_000);
    expect(refundableAmount(8_000, 3_000)).toBe(5_000);
    expect(refundableAmount(8_000, 8_000)).toBe(0);
  });

  it("never returns a negative balance", () => {
    expect(refundableAmount(8_000, 9_500)).toBe(0);
  });
});

describe("reversalReference", () => {
  it("uses a year and stable ledger suffix", () => {
    expect(reversalReference("cm1234abcd", new Date("2026-06-15T12:00:00Z"))).toBe("REV-2026-1234ABCD");
  });

  it("pads short source IDs", () => {
    expect(reversalReference("a1", new Date("2026-01-01T00:00:00Z"))).toBe("REV-2026-000000A1");
  });
});

describe("ledgerSign", () => {
  it("uses positive signs for charges and refunds and negative signs for reversals and payments", () => {
    expect(ledgerSign("CHARGE")).toBe("+");
    expect(ledgerSign("REVERSAL")).toBe("-");
    expect(ledgerSign("REFUND")).toBe("+");
    expect(ledgerSign("PAYMENT")).toBe("-");
  });
});
