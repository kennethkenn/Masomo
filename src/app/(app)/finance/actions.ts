"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";
import { requireModule } from "@/lib/rbac";
import { refundableAmount } from "@/lib/domain/ledger";

const refundSchema = z.object({
  paymentId: z.string().trim().min(1, "Payment not found."),
  amount: z.coerce.number().int().min(1, "Refund amount must be greater than zero."),
  reason: z.string().trim().min(3, "Enter a reason for the reimbursement.").max(200),
  reference: z.string().trim().max(100).optional().default(""),
});

function refresh(studentId: string) {
  revalidatePath("/finance");
  revalidatePath(`/students/${studentId}`);
  revalidatePath("/reports/fee-statement");
  revalidatePath("/reports/term-summary");
  revalidatePath("/");
}

export async function refundPayment(formData: FormData) {
  const user = await requireCapability("finance.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "FINANCE")) redirect("/forbidden");

  const returnTerm = String(formData.get("returnTerm") || "").trim();
  const destination = (query: string) => {
    const params = new URLSearchParams();
    if (returnTerm) params.set("term", returnTerm);
    params.set(query, "1");
    return `/finance?${params.toString()}`;
  };

  const parsed = refundSchema.safeParse({
    paymentId: formData.get("paymentId"),
    amount: formData.get("amount"),
    reason: formData.get("reason"),
    reference: formData.get("reference"),
  });
  if (!parsed.success) {
    redirect(destination("error") + `&message=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Check the refund form and try again.")}`);
  }

  const payment = await db.payment.findFirst({
    where: { id: parsed.data.paymentId, schoolId: school.id },
    include: {
      student: { select: { id: true, firstName: true, lastName: true } },
      term: { select: { label: true, year: true } },
      ledgerEntries: {
        where: { type: { in: ["PAYMENT", "REFUND"] } },
        select: { type: true, amount: true },
      },
    },
  });
  if (!payment) {
    redirect(destination("error") + `&message=${encodeURIComponent("Payment not found.")}`);
  }

  const refunded = payment.ledgerEntries
    .filter((entry) => entry.type === "REFUND")
    .reduce((sum, entry) => sum + entry.amount, 0);
  const remaining = refundableAmount(payment.amount, refunded);
  if (remaining <= 0) {
    redirect(destination("error") + `&message=${encodeURIComponent("This receipt has already been fully refunded.")}`);
  }
  if (parsed.data.amount > remaining) {
    redirect(
      destination("error") +
        `&message=${encodeURIComponent(`Refund cannot exceed the unrefunded amount of ${remaining} KES.`)}`,
    );
  }

  let refundId = "";
  try {
    const entry = await db.ledgerEntry.create({
      data: {
        schoolId: school.id,
        studentId: payment.studentId,
        termId: payment.termId,
        type: "REFUND",
        amount: parsed.data.amount,
        description: `Reimbursement: ${parsed.data.reason}`,
        receiptNo: payment.receiptNo,
        reference: parsed.data.reference,
        paymentId: payment.id,
        recordedById: user.id,
      },
    });
    refundId = entry.id;
  } catch (error) {
    console.error("refund payment failed", error);
    redirect(destination("error") + `&message=${encodeURIComponent("The refund could not be recorded. Try again.")}`);
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "payment.refunded",
    entityType: "ledger_entry",
    entityId: refundId,
    summary: `Reimbursed ${parsed.data.amount} KES against receipt ${payment.receiptNo} for ${payment.student.firstName} ${payment.student.lastName} (${payment.term.label} ${payment.term.year}) — ${parsed.data.reason}`,
    diff: {
      before: { receiptNo: payment.receiptNo, paymentAmount: payment.amount, refunded },
      after: { refunded: refunded + parsed.data.amount },
    },
  });

  refresh(payment.studentId);
  redirect(destination("refunded"));
}
