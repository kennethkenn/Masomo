"use client";

import { useState } from "react";
import { Plus, Receipt, Trash2 } from "lucide-react";
import { createIndividualCharge } from "./actions";
import { Button, Field, Input, Select } from "@/components/ui";

interface Row {
  key: number;
  name: string;
  amount: string;
}

const PRESETS = [
  { name: "Transport", amount: "2500" },
  { name: "Uniform", amount: "3500" },
  { name: "Library fine", amount: "500" },
  { name: "Trip contribution", amount: "2000" },
];

export function IndividualBillForm({
  students,
  terms,
  defaultStudentId,
  defaultTermId,
}: {
  students: {
    id: string;
    admNo: string;
    firstName: string;
    lastName: string;
    class: { name: string } | null;
  }[];
  terms: { id: string; label: string; year: number; isActive: boolean; status: string }[];
  defaultStudentId: string;
  defaultTermId: string;
}) {
  const [rows, setRows] = useState<Row[]>([{ key: 1, name: "", amount: "" }]);
  const [nextKey, setNextKey] = useState(2);

  const addRow = (preset?: { name: string; amount: string }) => {
    setRows((current) => [...current, { key: nextKey, name: preset?.name ?? "", amount: preset?.amount ?? "" }]);
    setNextKey((key) => key + 1);
  };

  const updateRow = (key: number, patch: Partial<Row>) => {
    setRows((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const removeRow = (key: number) => {
    setRows((current) => (current.length > 1 ? current.filter((row) => row.key !== key) : current));
  };

  return (
    <form action={createIndividualCharge} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Learner" htmlFor="studentId" required hint="The learner receiving this charge.">
          <Select id="studentId" name="studentId" defaultValue={defaultStudentId} required>
            <option value="">Select a learner</option>
            {students.map((student) => (
              <option key={student.id} value={student.id}>
                {student.firstName} {student.lastName} ({student.admNo})
                {student.class ? ` · ${student.class.name}` : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Term" htmlFor="termId" required hint="The account term this charge belongs to.">
          <Select id="termId" name="termId" defaultValue={defaultTermId} required>
            <option value="">Select a term</option>
            {terms.map((term) => (
              <option key={term.id} value={term.id} disabled={term.status === "CLOSED"}>
                {term.label} {term.year}
                {term.isActive ? " (current)" : ""}
                {term.status === "CLOSED" ? " (closed)" : ""}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <fieldset>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <legend className="text-xs font-bold uppercase text-muted">Bill items</legend>
          <div className="flex flex-wrap items-center gap-1.5">
            {PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => addRow(preset)}
                className="rounded-full border border-line bg-canvas px-2.5 py-1 text-[11px] font-medium text-muted hover:border-brand/40 hover:text-ink"
              >
                + {preset.name}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          {rows.map((row, index) => (
            <div key={row.key} className="grid gap-2 sm:grid-cols-[1fr_160px_36px]">
              <Input
                name="itemName"
                value={row.name}
                onChange={(event) => updateRow(row.key, { name: event.target.value })}
                placeholder={index === 0 ? "e.g. Transport, uniform, remedial class" : "Item description"}
                aria-label={`Bill item ${index + 1} description`}
                maxLength={100}
              />
              <Input
                name="itemAmount"
                type="number"
                min="1"
                step="1"
                value={row.amount}
                onChange={(event) => updateRow(row.key, { amount: event.target.value })}
                placeholder="Amount (KES)"
                aria-label={`Bill item ${index + 1} amount`}
              />
              <button
                type="button"
                onClick={() => removeRow(row.key)}
                disabled={rows.length === 1}
                className="inline-grid size-9 place-items-center rounded-md border border-line text-muted hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
                aria-label={`Remove bill item ${index + 1}`}
              >
                <Trash2 className="size-3.5" />
              </button>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={() => addRow()}
          className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline"
        >
          <Plus className="size-3.5" /> Add another item
        </button>
      </fieldset>

      <div className="rounded-md border border-line bg-canvas/60 px-4 py-3 text-xs leading-5 text-muted">
        This posts a new charge to the learner&apos;s immutable ledger for the selected term. If a bill
        already exists it is preserved and these items are appended; existing charges are never edited.
      </div>

      <div className="flex items-center gap-2">
        <Button type="submit">
          <Receipt className="size-4" /> Add charge to learner
        </Button>
      </div>
    </form>
  );
}
