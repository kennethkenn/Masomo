import { Trash2 } from "lucide-react";
import { removeCharge } from "./actions";
import { formatKES } from "@/lib/domain/format";

export function RemoveChargeForm({
  ledgerEntryId,
  amount,
  termLabel,
  returnStudent,
}: {
  ledgerEntryId: string;
  amount: number;
  termLabel: string;
  returnStudent?: string;
}) {
  if (amount <= 0) return null;

  return (
    <details className="inline-block text-left">
      <summary className="cursor-pointer list-none rounded-md border border-danger/30 px-2 py-1 text-xs font-semibold text-danger hover:bg-danger/5 [&::-webkit-details-marker]:hidden">
        Remove charge
      </summary>
      <form action={removeCharge} className="mt-2 w-64 space-y-2 rounded-md border border-line bg-[var(--color-surface)] p-3 shadow-sm">
        <input type="hidden" name="ledgerEntryId" value={ledgerEntryId} />
        {returnStudent ? <input type="hidden" name="returnStudent" value={returnStudent} /> : null}
        <p className="text-[11px] leading-4 text-muted">
          Remove a charge of{" "}
          <span className="font-semibold text-ink">{formatKES(amount)}</span> for{" "}
          <span className="font-semibold text-ink">{termLabel}</span>. A compensating reversal
          entry of <span className="font-semibold text-ink">-{formatKES(amount)}</span> will be appended to the ledger; the original charge remains unchanged.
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