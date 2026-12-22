"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";
import { requireModule } from "@/lib/rbac";

export interface FeeStructureFormState {
  error?: string;
  success?: string;
}

function refresh() {
  revalidatePath("/finance");
  revalidatePath("/finance/structure");
  revalidatePath("/students", "layout");
  revalidatePath("/reports/fee-statement");
  revalidatePath("/reports/term-summary");
  revalidatePath("/");
}

export async function saveFeeStructure(
  _prev: FeeStructureFormState | undefined,
  formData: FormData,
): Promise<FeeStructureFormState> {
  const user = await requireCapability("finance.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "FINANCE")) return { error: "The Finance module is disabled." };

  const termId = String(formData.get("termId") || "").trim();
  const classId = String(formData.get("classId") || "").trim() || null;
  const category = (String(formData.get("category") || "DAY").trim().toUpperCase() as "DAY" | "BOARDER");
  const applyToLearners = formData.get("applyToLearners") === "on";

  if (!termId) {
    return { error: "Please select an academic term." };
  }

  const term = await db.term.findFirst({
    where: { id: termId, schoolId: school.id },
  });
  if (!term) return { error: "Selected term not found." };
  if (term.status === "CLOSED") {
    return { error: "This term is closed. Configure fee structures for an open or upcoming term." };
  }

  // Parse itemized breakdown items
  const itemNames = formData.getAll("itemName").map(String);
  const itemAmounts = formData.getAll("itemAmount").map((val) => Math.max(0, parseInt(String(val), 10) || 0));

  const items: { name: string; amount: number; sortOrder: number }[] = [];
  for (let i = 0; i < itemNames.length; i++) {
    const name = itemNames[i]?.trim();
    const amount = itemAmounts[i] ?? 0;
    if (name && amount > 0) {
      items.push({ name, amount, sortOrder: i + 1 });
    }
  }

  if (items.length === 0) {
    return { error: "Please add at least one fee item with an amount." };
  }
  const totalItems = items.reduce((sum, item) => sum + item.amount, 0);
  let billedCount = 0;
  let preservedCount = 0;

  // Find or create fee structure
  const existing = await db.feeStructure.findFirst({
    where: {
      schoolId: school.id,
      termId,
      classId,
      category,
    },
  });

  let structureId = "";
  try {
    if (existing) {
      await db.feeItem.deleteMany({ where: { feeStructureId: existing.id } });
      await db.feeStructure.update({
        where: { id: existing.id },
        data: {
          items: {
            create: items,
          },
        },
      });
      structureId = existing.id;
    } else {
      const created = await db.feeStructure.create({
        data: {
          schoolId: school.id,
          termId,
          classId,
          category,
          items: {
            create: items,
          },
        },
      });
      structureId = created.id;
    }

    // Apply charges to enrolled learners if requested
    if (applyToLearners) {
      const studentsWhere: any = {
        schoolId: school.id,
        status: "ACTIVE",
        boarding: category,
      };
      if (classId) {
        studentsWhere.classId = classId;
      }

      const students = await db.student.findMany({
        where: studentsWhere,
        select: { id: true },
      });

      for (const student of students) {
        const existingCharge = await db.charge.findFirst({
          where: { studentId: student.id, termId },
          select: { id: true },
        });

        if (existingCharge) {
          // Billed accounts are immutable: fee structure edits never overwrite
          // an existing charge. Use an individual bill/credit correction instead.
          preservedCount += 1;
          continue;
        }

        await db.$transaction(async (tx) => {
          const charge = await tx.charge.create({
            data: {
              schoolId: school.id,
              studentId: student.id,
              termId,
              items: {
                create: items.map((it) => ({ name: it.name, amount: it.amount })),
              },
            },
          });
          await tx.ledgerEntry.create({
            data: {
              schoolId: school.id,
              studentId: student.id,
              termId,
              type: "CHARGE",
              amount: totalItems,
              description: "Term fee charge",
              chargeId: charge.id,
              recordedById: user.id,
            },
          });
        });
        billedCount += 1;
      }
    }
  } catch (err) {
    console.error("Save fee structure error", err);
    return { error: "Failed to save fee structure. Please retry." };
  }

  const targetClass = classId
    ? (await db.schoolClass.findUnique({ where: { id: classId }, select: { name: true } }))?.name
    : "All Classes";

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "fee_structure.saved",
    entityType: "fee_structure",
    entityId: structureId,
    summary: `Configured fee structure for ${targetClass} (${term.label} ${term.year}, ${category}) with ${items.length} line items`,
  });

  refresh();
  const billingNote = applyToLearners
    ? ` ${billedCount} learner${billedCount === 1 ? "" : "s"} billed${
        preservedCount ? `; ${preservedCount} existing bill${preservedCount === 1 ? "" : "s"} left unchanged` : ""
      }.`
    : "";
  return { success: `Fee structure for ${targetClass} successfully saved.${billingNote}` };
}

export async function deleteFeeStructure(formData: FormData) {
  const user = await requireCapability("finance.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "FINANCE")) redirect("/forbidden");
  const id = String(formData.get("id") || "").trim();

  const fs = await db.feeStructure.findFirst({
    where: { id, schoolId: school.id },
    include: { term: true, class: true },
  });
  if (!fs) return;

  await db.feeStructure.delete({ where: { id } });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "fee_structure.deleted",
    entityType: "fee_structure",
    entityId: id,
    summary: `Deleted fee structure for ${fs.class?.name || "All Classes"} (${fs.term.label} ${fs.term.year})`,
  });

  refresh();
}

