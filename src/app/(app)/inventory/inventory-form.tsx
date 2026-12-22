"use client";

import { useActionState } from "react";
import { AlertTriangle, Save } from "lucide-react";
import {
  createInventoryItem,
  updateInventoryItem,
  type InventoryFormState,
} from "./actions";
import { Alert, Button, Field, Input, Select, Textarea } from "@/components/ui";
import {
  INVENTORY_CATEGORIES,
  INVENTORY_CONDITIONS,
  INVENTORY_CONDITION_LABELS,
  type InventoryConditionValue,
} from "@/lib/domain/operations";

export interface InventoryFormValues {
  id?: string;
  code?: string;
  name?: string;
  category?: string;
  quantity?: number;
  unit?: string;
  location?: string;
  condition?: InventoryConditionValue;
  unitCost?: number;
  custodian?: string;
  notes?: string;
  lastCheckedAt?: string;
}

export function InventoryForm({
  item,
  defaultLastCheckedAt,
}: {
  item?: InventoryFormValues;
  defaultLastCheckedAt: string;
}) {
  const action = item?.id ? updateInventoryItem : createInventoryItem;
  const [state, formAction, pending] = useActionState<
    InventoryFormState | undefined,
    FormData
  >(action, undefined);

  return (
    <form action={formAction} className="space-y-4 p-5">
      {item?.id ? <input type="hidden" name="id" value={item.id} /> : null}
      {state?.error ? (
        <Alert tone="danger">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="size-3.5 shrink-0" /> {state.error}
          </span>
        </Alert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Item code" htmlFor="inventory-code" required hint="Unique stock or asset tag.">
          <Input id="inventory-code" name="code" defaultValue={item?.code ?? ""} required placeholder="e.g. TXT-ENG-001" />
        </Field>
        <Field label="Item name" htmlFor="inventory-name" required>
          <Input id="inventory-name" name="name" defaultValue={item?.name ?? ""} required placeholder="e.g. English Form 2 textbooks" />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Category" htmlFor="inventory-category" required>
          <Input
            id="inventory-category"
            name="category"
            list="inventory-category-options"
            defaultValue={item?.category ?? "General"}
            required
          />
          <datalist id="inventory-category-options">
            {INVENTORY_CATEGORIES.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
        </Field>
        <Field label="Condition" htmlFor="inventory-condition" required>
          <Select id="inventory-condition" name="condition" defaultValue={item?.condition ?? "GOOD"} required>
            {INVENTORY_CONDITIONS.map((condition) => (
              <option key={condition} value={condition}>
                {INVENTORY_CONDITION_LABELS[condition]}
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Quantity" htmlFor="inventory-quantity" required>
          <Input id="inventory-quantity" name="quantity" type="number" min={0} defaultValue={item?.quantity ?? 0} required />
        </Field>
        <Field label="Unit" htmlFor="inventory-unit" required>
          <Input id="inventory-unit" name="unit" defaultValue={item?.unit ?? "pcs"} required placeholder="pcs, boxes, sets" />
        </Field>
        <Field label="Unit cost (KES)" htmlFor="inventory-cost" required>
          <Input id="inventory-cost" name="unitCost" type="number" min={0} step={1} defaultValue={item?.unitCost ?? 0} required />
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Location / store" htmlFor="inventory-location">
          <Input id="inventory-location" name="location" defaultValue={item?.location ?? ""} placeholder="e.g. Science lab store" />
        </Field>
        <Field label="Custodian" htmlFor="inventory-custodian">
          <Input id="inventory-custodian" name="custodian" defaultValue={item?.custodian ?? ""} placeholder="Staff responsible" />
        </Field>
      </div>

      <Field label="Last checked" htmlFor="inventory-checked" hint="Leave blank if the item has not been checked yet.">
        <Input id="inventory-checked" name="lastCheckedAt" type="date" defaultValue={item?.lastCheckedAt ?? defaultLastCheckedAt} />
      </Field>

      <Field label="Notes" htmlFor="inventory-notes">
        <Textarea id="inventory-notes" name="notes" rows={2} defaultValue={item?.notes ?? ""} />
      </Field>

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          <Save className="size-4" /> {pending ? "Saving…" : item?.id ? "Update item" : "Add to inventory"}
        </Button>
      </div>
    </form>
  );
}
