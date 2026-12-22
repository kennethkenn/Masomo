"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";
import { isScopedRole, requireModule, teacherScope } from "@/lib/rbac";
import { canTransitionExamStatus, examStatusLabel } from "@/lib/domain/defaults";

export interface MarksFormState {
  error?: string;
  success?: string;
}

const markSchema = z.object({
  examId: z.string().min(1, "Exam required."),
  studentId: z.string().min(1, "Student required."),
  subjectId: z.string().min(1, "Subject required."),
  score: z
    .string()
    .trim()
    .optional()
    .default("")
    .refine(
      (val) => val === "" || (z.coerce.number().min(0).safeParse(val).success && z.coerce.number().max(10000).safeParse(val).success),
      "Enter a valid score.",
    ),
});

function refresh(examId: string) {
  revalidatePath(`/exams/${examId}`);
  revalidatePath("/exams");
  revalidatePath("/reports", "layout");
  revalidatePath("/");
}

export async function enterMarksAction(formData: FormData) {
  await enterMarks(undefined, formData);
}

export async function updateExamStatus(formData: FormData) {
  const user = await requireCapability("exams.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "EXAMS")) redirect("/forbidden");
  const examId = String(formData.get("examId") || "");
  const status = String(formData.get("status") || "") as "DRAFT" | "OPEN" | "LOCKED" | "PUBLISHED";

  if (!examId || !["DRAFT", "OPEN", "LOCKED", "PUBLISHED"].includes(status)) {
    redirect("/exams?error=Invalid%20exam%20status.");
  }

  const exam = await db.exam.findFirst({
    where: { id: examId, schoolId: school.id },
    select: { id: true, status: true, name: true },
  });
  if (!exam) redirect("/exams?error=Exam%20not%20found.");

  if (!canTransitionExamStatus(exam.status, status)) {
    const message =
      exam.status === "PUBLISHED" && status === "OPEN"
        ? "Published exams must first be reverted to closed before reopening."
        : `An exam cannot move from ${examStatusLabel(exam.status)} to ${examStatusLabel(status)}.`;
    redirect(`/exams/${examId}?error=${encodeURIComponent(message)}`);
  }

  await db.exam.update({
    where: { id: exam.id },
    data: {
      status,
      publishedAt:
        status === "PUBLISHED" ? new Date() : exam.status === "PUBLISHED" ? null : undefined,
    },
  });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "exam.status.updated",
    entityType: "exam",
    entityId: examId,
    summary:
      status === "LOCKED"
        ? `Closed exam "${exam.name}" and locked marks against changes`
        : status === "OPEN"
          ? `Opened exam "${exam.name}" for mark entry`
          : status === "PUBLISHED"
            ? `Published results for exam "${exam.name}"`
            : `Changed exam "${exam.name}" status to ${examStatusLabel(status)}`,
    diff: { before: exam.status, after: status },
  });

  refresh(examId);
  redirect(`/exams/${examId}?status=${status.toLowerCase()}`);
}

export async function enterMarks(
  _prev: MarksFormState | undefined,
  formData: FormData,
): Promise<MarksFormState> {
  const user = await requireCapability("marks.enter");
  const school = await requireSchool();
  if (!requireModule(school.modules, "EXAMS")) return { error: "The Exams module is disabled." };
  const scope = isScopedRole(user.role) ? teacherScope(user.staff) : { classIds: [], subjectIds: [] };

  const parsed = markSchema.safeParse({
    examId: formData.get("examId"),
    studentId: formData.get("studentId"),
    subjectId: formData.get("subjectId"),
    score: formData.get("score"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the score and try again." };
  }

  const exam = await db.exam.findFirst({
    where: { id: parsed.data.examId, schoolId: school.id },
    select: { id: true, maxMarks: true, status: true },
  });
  if (!exam) return { error: "Exam not found." };
  if (exam.status === "DRAFT") {
    return { error: "This exam is still a draft. Open the exam before entering marks." };
  }
  if (exam.status === "LOCKED") {
    return { error: "This exam is closed. Reopen it before entering or changing marks." };
  }
  if (exam.status === "PUBLISHED") {
    return { error: "Cannot enter marks for a published exam." };
  }

  const score = parsed.data.score === "" ? null : Number(parsed.data.score);
  if (score != null && (score < 0 || score > exam.maxMarks)) {
    return { error: `Score must be between 0 and ${exam.maxMarks}.` };
  }

  const student = await db.student.findFirst({
    where: { id: parsed.data.studentId, schoolId: school.id },
    select: { id: true, firstName: true, lastName: true, classId: true },
  });
  if (!student) return { error: "Student not found." };

  if (isScopedRole(user.role)) {
    if (!scope.subjectIds.includes(parsed.data.subjectId)) {
      return { error: "You can only enter marks for subjects you teach." };
    }
    if (!student.classId || !scope.classIds.includes(student.classId)) {
      return { error: "You can only enter marks for learners in your assigned classes." };
    }
  }

  const subject = await db.subject.findFirst({
    where: { id: parsed.data.subjectId, schoolId: school.id },
    select: { id: true, name: true },
  });
  if (!subject) return { error: "Subject not found." };

  try {
    await db.mark.upsert({
      where: {
        examId_studentId_subjectId: {
          examId: parsed.data.examId,
          studentId: parsed.data.studentId,
          subjectId: parsed.data.subjectId,
        },
      },
      create: {
        examId: parsed.data.examId,
        studentId: parsed.data.studentId,
        subjectId: parsed.data.subjectId,
        score,
      },
      update: { score },
    });
  } catch (error) {
    console.error("enter marks failed", error);
    return { error: "The score could not be saved. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "mark.entered",
    entityType: "mark",
    entityId: `${parsed.data.examId}-${parsed.data.studentId}-${parsed.data.subjectId}`,
    summary: `Entered score ${score ?? "—"} for ${student.firstName} ${student.lastName} in ${subject.name}`,
  });

  refresh(parsed.data.examId);
  return { success: `Score saved for ${student.firstName} ${student.lastName}.` };
}
