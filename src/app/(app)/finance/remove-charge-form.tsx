import { Trash2 } from "lucide-react";
import { removeCharge } from "./actions";
import { formatKES } from "@/lib/domain/format";

export function RemoveChargeForm({
  chargeId,
  amount,
  termLabel,
}: {
  chargeId: string;
  amount: number;
  termLabel: string;
}) {
  if (amount <= 0) return null;

  return (
    <details className="inline-block text-left">
      <summary className="cursor-pointer list-none text-xs font-semibold text-danger hover:underline [&::-webkit-details-marker]:hidden">
        Remove
      </summary>
      <form action={removeCharge} className="mt-2 w-64 space-y-2 rounded-md border border-line bg-[var(--color-surface)] p-3 shadow-sm">
        <input type="hidden" name="chargeId" value={chargeId} />
        <p className="text-[11px] leading-4 text-muted">
          Remove a charge of <span className="font-semibold text-ink">{formatKES(amount)}</span> for{" "}
          <span className="font-semibold text-ink">{termLabel}</span>. A compensating reversal is
          posted and the charge is deleted; the original ledger entry is kept.
        </p>
        <label className="block text-[11px] font-semibold text-muted">
          Reason
          <input
            name="reason"
            required
            minLength={3}
            maxLength={200}
            className="form-control mt-1 h-8 text-xs"
            placeholder="e.g. Raised in error"
          />
        </label>
        <button
          type="submit"
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[var(--brand)] px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
        >
          <Trash2 className="size-3.5" /> Remove charge
        </button>
      </form>
    </details>
  );
}