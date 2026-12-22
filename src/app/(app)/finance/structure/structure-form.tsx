"use client";

import { useState, useActionState } from "react";
import { AlertTriangle, CheckCircle2, Plus, Save, Trash2, Wallet } from "lucide-react";
import { saveFeeStructure, type FeeStructureFormState } from "./actions";
import { Alert, Button, Field, Input, Select } from "@/components/ui";
import { formatKES } from "@/lib/domain/format";

interface FeeItemInput {
  id: string;
  name: string;
  amount: number;
}

const COMMON_FEE_PRESETS = [
  { name: "Tuition Fee", amount: 18000 },
  { name: "Meals & Lunch", amount: 6000 },
  { name: "Sports & Co-curricular", amount: 2000 },
  { name: "Examination & Assessment", amount: 1500 },
  { name: "ICT & Digital Learning", amount: 2500 },
  { name: "Maintenance & Development", amount: 1500 },
];

export function FeeStructureForm({
  terms,
  classes,
}: {
  terms: { id: string; label: string; year: number; isActive: boolean }[];
  classes: { id: string; name: string }[];
}) {
  const [state, formAction, pending] = useActionState<FeeStructureFormState | undefined, FormData>(
    saveFeeStructure,
    undefined,
  );

  const defaultTermId = terms.find((t) => t.isActive)?.id ?? terms[0]?.id ?? "";

  const [items, setItems] = useState<FeeItemInput[]>([
    { id: "1", name: "Tuition Fee", amount: 18000 },
    { id: "2", name: "Meals & Lunch", amount: 6000 },
    { id: "3", name: "Sports & Co-curricular", amount: 2000 },
    { id: "4", name: "Examination & Assessment", amount: 1500 },
  ]);

  const total = items.reduce((sum, item) => sum + (item.amount || 0), 0);

  function addItem(preset?: { name: string; amount: number }) {
    setItems((prev) => [
      ...prev,
      {
        id: Math.random().toString(36).substring(2, 9),
        name: preset?.name || "",
        amount: preset?.amount || 0,
      },
    ]);
  }

  function removeItem(id: string) {
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  function updateItem(id: string, field: "name" | "amount", value: any) {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, [field]: field === "amount" ? Math.max(0, parseInt(value, 10) || 0) : value } : i)),
    );
  }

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
        <Alert tone="success">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5 shrink-0" />
            {state.success}
          </span>
        </Alert>
      ) : null}

      {/* Target Class & Term */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Academic Term" htmlFor="termId" required hint="Select term to configure">
          <Select id="termId" name="termId" defaultValue={defaultTermId} required>
            {terms.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label} {t.year} {t.isActive ? "(Active)" : ""}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Target Class" htmlFor="classId" hint="Class specific or all classes">
          <Select id="classId" name="classId" defaultValue="">
            <option value="">All Classes (General School Fee)</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </Field>

        <Field label="Learner Type" htmlFor="category" required hint="Day scholar or boarding">
          <Select id="category" name="category" defaultValue="DAY">
            <option value="DAY">Day Scholar</option>
            <option value="BOARDER">Boarder</option>
          </Select>
        </Field>
      </div>

      {/* Itemized Breakdown Table */}
      <div className="card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4 mb-4">
          <div>
            <h3 className="text-sm font-semibold text-ink">Itemized Fee Breakdown</h3>
            <p className="text-xs text-muted mt-0.5">Define each fee component and amount in KES</p>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted">Quick add:</span>
            {COMMON_FEE_PRESETS.slice(3).map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => addItem(p)}
                className="rounded-md border border-line bg-canvas/40 px-2 py-1 text-xs font-medium text-muted hover:border-brand/40 hover:text-ink cursor-pointer"
              >
                + {p.name.split(" ")[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          {items.map((item, idx) => (
            <div key={item.id} className="flex items-center gap-3">
              <span className="text-xs text-muted w-6 text-right tabular">{idx + 1}.</span>
              <div className="flex-1">
                <input
                  type="text"
                  name="itemName"
                  value={item.name}
                  onChange={(e) => updateItem(item.id, "name", e.target.value)}
                  placeholder="e.g. Tuition, Lunch, Sports"
                  required
                  className="form-control"
                />
              </div>
              <div className="w-36">
                <div className="relative">
                  <span className="absolute left-2.5 top-2 text-xs font-bold text-muted uppercase">KES</span>
                  <input
                    type="number"
                    name="itemAmount"
                    min="0"
                    step="50"
                    value={item.amount || ""}
                    onChange={(e) => updateItem(item.id, "amount", e.target.value)}
                    placeholder="0"
                    required
                    className="form-control tabular pl-10 pr-3 text-right"
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => removeItem(item.id)}
                disabled={items.length <= 1}
                className="grid size-9 place-items-center rounded-lg text-muted/60 hover:text-danger hover:bg-danger/10 disabled:opacity-30 cursor-pointer"
                title="Remove item"
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="mt-4 pt-4 border-t border-line flex items-center justify-between">
          <button
            type="button"
            onClick={() => addItem()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline cursor-pointer"
          >
            <Plus className="size-4" /> Add custom fee item
          </button>
          <div className="text-right">
            <span className="text-xs text-muted mr-3">Total Term Fee:</span>
            <span className="tabular font-bold text-ink text-base">
              {formatKES(total)}
            </span>
          </div>
        </div>
      </div>

      {/* Sync with enrolled learners checkbox */}
      <div className="rounded-md border border-line bg-canvas/60 p-4">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            name="applyToLearners"
            defaultChecked
            className="mt-1 size-4 rounded border-line text-brand accent-[var(--brand)]"
          />
          <div>
            <span className="block text-xs font-semibold text-ink">
              Automatically raise/sync term billing for active learners
            </span>
            <span className="block text-xs text-muted mt-0.5">
              Generates term fee invoices for learners enrolled in this class so student fee balances and arrears update immediately.
            </span>
          </div>
        </label>
      </div>

      <div className="flex items-center gap-3 pt-2">
        <Button type="submit" disabled={pending}>
          <Save className="size-4" />
          {pending ? "Saving fee structure…" : "Save fee structure"}
        </Button>
      </div>
    </form>
  );
}

