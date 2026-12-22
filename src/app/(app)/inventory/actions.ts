"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";
import { requireModule } from "@/lib/rbac";
import { INVENTORY_CONDITIONS } from "@/lib/domain/operations";

export interface InventoryFormState {
  error?: string;
}

const itemSchema = z.object({
  code: z.string().trim().min(1, "Enter an asset or stock code.").max(40).transform((value) => value.toUpperCase()),
  name: z.string().trim().min(2, "Enter the item name.").max(120),
  category: z.string().trim().min(1, "Choose a category.").max(60),
  quantity: z.coerce.number().int("Quantity must be a whole number.").min(0, "Quantity cannot be negative.").max(1_000_000),
  unit: z.string().trim().min(1, "Enter a unit of measure.").max(20),
  location: z.string().trim().max(120).optional().default(""),
  condition: z.enum(INVENTORY_CONDITIONS, "Choose the item condition."),
  unitCost: z.coerce.number().int("Unit cost must be a whole number.").min(0, "Unit cost cannot be negative.").max(100_000_000),
  custodian: z.string().trim().max(120).optional().default(""),
  notes: z.string().trim().max(1000).optional().default(""),
  lastCheckedAt: z.string().trim().optional().default(""),
});

function parseDateOnly(value: string) {
  if (!value) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

function refresh(id?: string) {
  revalidatePath("/inventory");
  if (id) revalidatePath(`/inventory/${id}`);
  revalidatePath("/");
}

export async function createInventoryItem(
  _prev: InventoryFormState | undefined,
  formData: FormData,
): Promise<InventoryFormState> {
  const user = await requireCapability("inventory.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "INVENTORY")) {
    return { error: "The Inventory module is disabled." };
  }

  const parsed = itemSchema.safeParse({
    code: formData.get("code"),
    name: formData.get("name"),
    category: formData.get("category"),
    quantity: formData.get("quantity"),
    unit: formData.get("unit"),
    location: formData.get("location"),
    condition: formData.get("condition"),
    unitCost: formData.get("unitCost"),
    custodian: formData.get("custodian"),
    notes: formData.get("notes"),
    lastCheckedAt: formData.get("lastCheckedAt"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the item details and try again." };
  }
  if (parsed.data.lastCheckedAt && !parseDateOnly(parsed.data.lastCheckedAt)) {
    return { error: "Choose a valid last-checked date." };
  }

  const duplicate = await db.inventoryItem.findFirst({
    where: { schoolId: school.id, code: parsed.data.code },
    select: { id: true },
  });
  if (duplicate) return { error: `An item with code ${parsed.data.code} already exists.` };

  let itemId = "";
  try {
    const item = await db.inventoryItem.create({
      data: {
        schoolId: school.id,
        code: parsed.data.code,
        name: parsed.data.name,
        category: parsed.data.category,
        quantity: parsed.data.quantity,
        unit: parsed.data.unit,
        location: parsed.data.location,
        condition: parsed.data.condition,
        unitCost: parsed.data.unitCost,
        custodian: parsed.data.custodian,
        notes: parsed.data.notes,
        lastCheckedAt: parseDateOnly(parsed.data.lastCheckedAt),
      },
    });
    itemId = item.id;
  } catch (error) {
    console.error("create inventory item failed", error);
    return { error: "The inventory item could not be saved. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "inventory.created",
    entityType: "inventory_item",
    entityId: itemId,
    summary: `Added inventory item ${parsed.data.code} - ${parsed.data.name} (${parsed.data.quantity} ${parsed.data.unit})`,
  });

  refresh();
  redirect("/inventory?created=1");
}

export async function updateInventoryItem(
  _prev: InventoryFormState | undefined,
  formData: FormData,
): Promise<InventoryFormState> {
  const user = await requireCapability("inventory.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "INVENTORY")) {
    return { error: "The Inventory module is disabled." };
  }
  const id = String(formData.get("id") || "").trim();

  const existing = await db.inventoryItem.findFirst({
    where: { id, schoolId: school.id },
    select: { id: true, code: true, name: true },
  });
  if (!existing) return { error: "Inventory item not found." };

  const parsed = itemSchema.safeParse({
    code: formData.get("code"),
    name: formData.get("name"),
    category: formData.get("category"),
    quantity: formData.get("quantity"),
    unit: formData.get("unit"),
    location: formData.get("location"),
    condition: formData.get("condition"),
    unitCost: formData.get("unitCost"),
    custodian: formData.get("custodian"),
    notes: formData.get("notes"),
    lastCheckedAt: formData.get("lastCheckedAt"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the item details and try again." };
  }
  if (parsed.data.lastCheckedAt && !parseDateOnly(parsed.data.lastCheckedAt)) {
    return { error: "Choose a valid last-checked date." };
  }

  const duplicate = await db.inventoryItem.findFirst({
    where: { schoolId: school.id, code: parsed.data.code, id: { not: id } },
    select: { id: true },
  });
  if (duplicate) return { error: `An item with code ${parsed.data.code} already exists.` };

  try {
    await db.inventoryItem.update({
      where: { id },
      data: {
        code: parsed.data.code,
        name: parsed.data.name,
        category: parsed.data.category,
        quantity: parsed.data.quantity,
        unit: parsed.data.unit,
        location: parsed.data.location,
        condition: parsed.data.condition,
        unitCost: parsed.data.unitCost,
        custodian: parsed.data.custodian,
        notes: parsed.data.notes,
        lastCheckedAt: parseDateOnly(parsed.data.lastCheckedAt),
      },
    });
  } catch (error) {
    console.error("update inventory item failed", error);
    return { error: "The inventory item could not be updated. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "inventory.updated",
    entityType: "inventory_item",
    entityId: id,
    summary: `Updated inventory item ${parsed.data.code} - ${parsed.data.name} (${parsed.data.quantity} ${parsed.data.unit}, ${parsed.data.condition.toLowerCase()})`,
  });

  refresh(id);
  redirect(`/inventory/${id}?updated=1`);
}

export async function deleteInventoryItem(formData: FormData) {
  const user = await requireCapability("inventory.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "INVENTORY")) redirect("/forbidden");
  const id = String(formData.get("id") || "").trim();

  const item = await db.inventoryItem.findFirst({
    where: { id, schoolId: school.id },
    select: { id: true, code: true, name: true },
  });
  if (!item) redirect("/inventory?error=Inventory%20item%20not%20found.");

  await db.inventoryItem.delete({ where: { id: item.id } });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "inventory.deleted",
    entityType: "inventory_item",
    entityId: item.id,
    summary: `Deleted inventory item ${item.code} - ${item.name}`,
  });

  refresh();
  redirect("/inventory?deleted=1");
}
