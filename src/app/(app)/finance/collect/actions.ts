"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";
import { requireModule } from "@/lib/rbac";

export interface PaymentFormState {
  error?: string;
  success?: string;
}

const paymentSchema = z.object({
  studentId: z.string().trim().min(1, "Choose a learner."),
  termId: z.string().trim().min(1, "Choose a term."),
  amount: z.coerce.number().int().min(1, "Amount must be greater than zero."),
  method: z.enum(["MPESA", "CASH", "BANK"], "Choose a payment method."),
  receiptNo: z.string().trim().min(1, "Enter a receipt number.").max(50),
  reference: z.string().trim().max(100).optional().default(""),
});

function refresh(studentId?: string) {
  revalidatePath("/finance");
  revalidatePath("/");
  revalidatePath("/reports/fee-statement");
  revalidatePath("/reports/term-summary");
  if (studentId) revalidatePath(`/students/${studentId}`);
}

export async function createPayment(
  _prev: PaymentFormState | undefined,
  formData: FormData,
): Promise<PaymentFormState> {
  const user = await requireCapability("finance.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "FINANCE")) return { error: "The Finance module is disabled." };

  const parsed = paymentSchema.safeParse({
    studentId: formData.get("studentId"),
    termId: formData.get("termId"),
    amount: formData.get("amount"),
    method: formData.get("method"),
    receiptNo: formData.get("receiptNo"),
    reference: formData.get("reference"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const student = await db.student.findFirst({
    where: { id: parsed.data.studentId, schoolId: school.id },
    select: { id: true, firstName: true, lastName: true },
  });
  if (!student) return { error: "Learner not found." };

  const term = await db.term.findFirst({
    where: { id: parsed.data.termId, schoolId: school.id },
    select: { id: true, label: true, year: true, status: true },
  });
  if (!term) return { error: "Term not found." };
  if (term.status === "CLOSED") {
    return { error: "This term is closed. Select an open or upcoming term for new payments." };
  }

  const duplicate = await db.payment.findFirst({
    where: { schoolId: school.id, receiptNo: parsed.data.receiptNo },
    select: { id: true },
  });
  if (duplicate) return { error: "That receipt number is already in use." };

  let paymentId = "";
  try {
    const payment = await db.$transaction(async (tx) => {
      const created = await tx.payment.create({
        data: {
          schoolId: school.id,
          studentId: student.id,
          termId: term.id,
          amount: parsed.data.amount,
          method: parsed.data.method,
          receiptNo: parsed.data.receiptNo,
          reference: parsed.data.reference,
          recordedById: user.id,
        },
      });
      await tx.ledgerEntry.create({
        data: {
          schoolId: school.id,
          studentId: student.id,
          termId: term.id,
          type: "PAYMENT",
          amount: parsed.data.amount,
          description: "Fee payment",
          receiptNo: parsed.data.receiptNo,
          reference: parsed.data.reference,
          paymentId: created.id,
          recordedById: user.id,
          createdAt: created.paidAt,
        },
      });
      return created;
    });
    paymentId = payment.id;
  } catch (error) {
    console.error("record payment failed", error);
    return { error: "The payment could not be recorded. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "payment.recorded",
    entityType: "payment",
    entityId: paymentId,
    summary: `Recorded payment of ${parsed.data.amount} KES for ${student.firstName} ${student.lastName} (${term.label} ${term.year})`,
  });

  refresh(student.id);
  redirect(`/finance?recorded=1`);
}
