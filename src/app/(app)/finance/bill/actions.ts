"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";
import { requireModule } from "@/lib/rbac";

export async function createIndividualCharge(formData: FormData) {
  const user = await requireCapability("finance.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "FINANCE")) redirect("/forbidden");

  const studentId = String(formData.get("studentId") || "").trim();
  const termId = String(formData.get("termId") || "").trim();
  const failure = (message: string): never =>
    redirect(`/finance/bill?student=${encodeURIComponent(studentId)}&error=${encodeURIComponent(message)}`);

  if (!studentId) return failure("Choose a learner to bill.");
  if (!termId) return failure("Choose a term for this bill.");

  const [student, term] = await Promise.all([
    db.student.findFirst({
      where: { id: studentId, schoolId: school.id },
      select: { id: true, admNo: true, firstName: true, lastName: true, status: true },
    }),
    db.term.findFirst({
      where: { id: termId, schoolId: school.id },
      select: { id: true, label: true, year: true, status: true },
    }),
  ]);
  if (!student) return failure("Learner not found.");
  if (student.status !== "ACTIVE") return failure("Only active learners can be billed.");
  if (!term) return failure("Term not found.");
  if (term.status === "CLOSED") return failure("This term is closed. Choose an open or upcoming term.");

  const itemNames = formData.getAll("itemName").map(String);
  const itemAmounts = formData.getAll("itemAmount").map(String);
  const items: { name: string; amount: number }[] = [];

  for (let index = 0; index < itemNames.length; index += 1) {
    const name = itemNames[index]?.trim() ?? "";
    const rawAmount = itemAmounts[index]?.trim() ?? "";
    if (!name && !rawAmount) continue;
    if (!name) return failure("Enter a description for every billed item.");
    if (name.length > 100) return failure("Keep each bill item under 100 characters.");
    const amount = Number(rawAmount);
    if (!Number.isInteger(amount) || amount <= 0) {
      return failure("Each bill item needs a whole-shilling amount greater than zero.");
    }
    if (amount > 10_000_000) return failure("A single bill item cannot exceed 10,000,000 KES.");
    items.push({ name, amount });
  }

  if (!items.length) return failure("Add at least one bill item.");
  if (items.length > 20) return failure("Add no more than 20 items per bill.");

  const total = items.reduce((sum, item) => sum + item.amount, 0);
  const description = `Individual bill: ${items
    .map((item) => item.name)
    .slice(0, 4)
    .join(", ")}${items.length > 4 ? "…" : ""}`;

  let chargeId = "";
  try {
    chargeId = await db.$transaction(async (tx) => {
      const existing = await tx.charge.findUnique({
        where: { studentId_termId: { studentId: student.id, termId: term.id } },
        select: { id: true },
      });

      const charge = existing
        ? existing
        : await tx.charge.create({
            data: { schoolId: school.id, studentId: student.id, termId: term.id },
            select: { id: true },
          });

      await tx.chargeItem.createMany({
        data: items.map((item) => ({ chargeId: charge.id, name: item.name, amount: item.amount })),
      });

      await tx.ledgerEntry.create({
        data: {
          schoolId: school.id,
          studentId: student.id,
          termId: term.id,
          type: "CHARGE",
          amount: total,
          description,
          chargeId: charge.id,
          recordedById: user.id,
        },
      });
      return charge.id;
    });
  } catch (error) {
    console.error("individual billing failed", error);
    return failure("The individual bill could not be created. Try again.");
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "charge.individual.created",
    entityType: "charge",
    entityId: chargeId,
    summary: `Billed ${student.firstName} ${student.lastName} (${student.admNo}) ${total} KES for ${term.label} ${term.year}: ${items.map((item) => `${item.name} ${item.amount}`).join(", ")}`,
  });

  revalidatePath("/finance");
  revalidatePath("/finance/bill");
  revalidatePath(`/students/${student.id}`);
  revalidatePath("/students", "layout");
  revalidatePath("/reports/fee-statement");
  revalidatePath("/reports/term-summary");
  revalidatePath("/");
  redirect(`/finance?billed=1&term=${encodeURIComponent(term.id)}`);
}
