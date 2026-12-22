"use client";

import { useActionState } from "react";
import { AlertTriangle, Save, Wallet } from "lucide-react";
import { createPayment, type PaymentFormState } from "./actions";
import { Alert, Button, Field, Input, Select } from "@/components/ui";

export function PaymentForm({
  students,
  terms,
}: {
  students: { id: string; admNo: string; firstName: string; lastName: string; class: { name: string } | null }[];
  terms: { id: string; label: string; year: number; isActive: boolean; status: string }[];
}) {
  const [state, formAction, pending] = useActionState<PaymentFormState | undefined, FormData>(
    createPayment,
    undefined,
  );

  return (
    <form action={formAction} className="space-y-6">
      {state?.error ? (
        <Alert tone="danger">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 shrink-0" />
            {state.error}
          </span>
        </Alert>
      ) : null}
      {state?.success ? (
        <Alert tone="success">{state.success}</Alert>
      ) : null}

      <fieldset className="space-y-4">
        <legend className="mb-2 text-xs font-bold uppercase text-muted">
          Payment details
        </legend>
        <Field label="Learner" htmlFor="studentId" required hint="Choose the learner being paid for.">
          <Select id="studentId" name="studentId" required>
            <option value="">Select a learner</option>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.firstName} {s.lastName} ({s.admNo}){s.class ? ` · ${s.class.name}` : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Term" htmlFor="termId" required hint="The term this payment applies to.">
          <Select id="termId" name="termId" required>
            <option value="">Select a term</option>
            {terms.map((t) => (
              <option key={t.id} value={t.id} disabled={t.status === "CLOSED"}>
                {t.label} {t.year}
                {t.isActive ? " (current)" : ""}
                {t.status === "CLOSED" ? " (closed)" : ""}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Amount (KES)" htmlFor="amount" required hint="Amount paid.">
            <Input id="amount" name="amount" type="number" min="1" step="1" required />
          </Field>
          <Field label="Method" htmlFor="method" required>
            <Select id="method" name="method" defaultValue="MPESA">
              <option value="MPESA">M-Pesa</option>
              <option value="CASH">Cash</option>
              <option value="BANK">Bank transfer</option>
            </Select>
          </Field>
        </div>
        <Field label="Receipt number" htmlFor="receiptNo" required hint="Unique receipt number from the receipt book.">
          <Input id="receiptNo" name="receiptNo" required maxLength={50} placeholder="REC-2026-001" />
        </Field>
        <Field label="Reference" htmlFor="reference" hint="M-Pesa code, bank reference, etc.">
          <Input id="reference" name="reference" maxLength={100} placeholder="e.g. QAB1234567" />
        </Field>
      </fieldset>

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          <Wallet className="size-4" /> {pending ? "Recording…" : "Record payment"}
        </Button>
      </div>
    </form>
  );
}
