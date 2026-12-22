"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";

export interface ExamFormState {
  error?: string;
  success?: string;
}

const examSchema = z.object({
  name: z.string().trim().min(2, "Enter the exam name.").max(120),
  type: z.string().trim().min(1, "Choose an exam type.").max(60),
  termId: z.string().trim().min(1, "Choose a term."),
  maxMarks: z.coerce.number().int().min(1, "Max marks must be at least 1.").max(1000),
  opens: z.string().trim().optional().default(""),
  closes: z.string().trim().optional().default(""),
  status: z.enum(["DRAFT", "OPEN", "LOCKED", "PUBLISHED"]),
});

function refresh() {
  revalidatePath("/exams");
  revalidatePath("/terms");
  revalidatePath("/");
}

export async function createExam(
  _prev: ExamFormState | undefined,
  formData: FormData,
): Promise<ExamFormState> {
  const user = await requireCapability("exams.manage");
  const school = await requireSchool();

  const parsed = examSchema.safeParse({
    name: formData.get("name"),
    type: formData.get("type"),
    termId: formData.get("termId"),
    maxMarks: formData.get("maxMarks"),
    opens: formData.get("opens"),
    closes: formData.get("closes"),
    status: formData.get("status"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const term = await db.term.findFirst({
    where: { id: parsed.data.termId, schoolId: school.id },
    select: { id: true, label: true, year: true, status: true },
  });
  if (!term) return { error: "Selected term not found." };
  if (term.status === "CLOSED") {
    return { error: "This term is closed. Create exams for an open or upcoming term." };
  }

  const opens = parsed.data.opens ? new Date(`${parsed.data.opens}T00:00:00.000Z`) : null;
  const closes = parsed.data.closes ? new Date(`${parsed.data.closes}T00:00:00.000Z`) : null;

  if (opens && Number.isNaN(opens.getTime())) {
    return { error: "Please enter a valid opening date." };
  }
  if (closes && Number.isNaN(closes.getTime())) {
    return { error: "Please enter a valid closing date." };
  }
  if (opens && closes && closes < opens) {
    return { error: "Closing date cannot be before opening date." };
  }

  let examId = "";
  try {
    const exam = await db.exam.create({
      data: {
        schoolId: school.id,
        termId: term.id,
        name: parsed.data.name,
        type: parsed.data.type,
        maxMarks: parsed.data.maxMarks,
        opens,
        closes,
        status: parsed.data.status,
        publishedAt: parsed.data.status === "PUBLISHED" ? new Date() : null,
      },
    });
    examId = exam.id;
  } catch (error) {
    console.error("create exam failed", error);
    return { error: "The exam could not be created. Please try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "exam.created",
    entityType: "exam",
    entityId: examId,
    summary: `Created exam "${parsed.data.name}" (${term.label} ${term.year})`,
  });

  refresh();
  redirect(`/exams/${examId}?created=1`);
}
