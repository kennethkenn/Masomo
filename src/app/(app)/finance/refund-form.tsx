import { RotateCcw } from "lucide-react";
import { refundPayment } from "./actions";
import { formatKES } from "@/lib/domain/format";

export function RefundForm({
  paymentId,
  receiptNo,
  refundable,
  returnTerm,
  returnStudent,
}: {
  paymentId: string;
  receiptNo: string;
  refundable: number;
  returnTerm: string;
  returnStudent?: string;
}) {
  if (refundable <= 0) return null;

  return (
    <details className="inline-block text-left">
      <summary className="cursor-pointer list-none text-xs font-semibold text-brand hover:underline [&::-webkit-details-marker]:hidden">
        Refund
      </summary>
      <form action={refundPayment} className="mt-2 w-64 space-y-2 rounded-md border border-line bg-[var(--color-surface)] p-3 shadow-sm">
        <input type="hidden" name="paymentId" value={paymentId} />
        <input type="hidden" name="returnTerm" value={returnTerm} />
        <input type="hidden" name="returnStudent" value={returnStudent ?? ""} />
        <p className="text-[11px] leading-4 text-muted">
          Reimburse up to <span className="font-semibold text-ink">{formatKES(refundable)}</span> for{" "}
          <span className="font-mono">{receiptNo}</span>. A compensating ledger entry is posted; the
          receipt is kept.
        </p>
        <label className="block text-[11px] font-semibold text-muted">
          Amount (KES)
          <input
            name="amount"
            type="number"
            min="1"
            max={refundable}
            step="1"
            required
            className="form-control mt-1 h-8 text-xs"
            placeholder={String(refundable)}
          />
        </label>
        <label className="block text-[11px] font-semibold text-muted">
          Reason
          <input
            name="reason"
            required
            minLength={3}
            maxLength={200}
            className="form-control mt-1 h-8 text-xs"
            placeholder="e.g. Overpayment refund"
          />
        </label>
        <label className="block text-[11px] font-semibold text-muted">
          Reference (optional)
          <input
            name="reference"
            maxLength={100}
            className="form-control mt-1 h-8 text-xs"
            placeholder="Cash / M-Pesa code"
          />
        </label>
        <button
          type="submit"
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
        >
          <RotateCcw className="size-3.5" /> Post refund
        </button>
      </form>
    </details>
  );
}
