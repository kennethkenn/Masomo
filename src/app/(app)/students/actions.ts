"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { nextAdmissionNumber } from "@/lib/data/students";
import { logAudit } from "@/lib/actions/audit";
import { STUDENT_STATUSES, STUDENT_STATUS_LABELS, type StudentStatusValue } from "@/lib/domain/students";

export interface StudentFormState {
  error?: string;
}

const studentSchema = z.object({
  admNo: z.string().trim().max(30, "Keep the admission number under 30 characters.").optional().default(""),
  firstName: z.string().trim().min(1, "Enter the first name.").max(60),
  lastName: z.string().trim().min(1, "Enter the last name.").max(60),
  gender: z.enum(["FEMALE", "MALE"], "Choose the learner's gender."),
  classId: z.string().trim().optional().default(""),
  upi: z.string().trim().max(40).optional().default(""),
  guardianName: z.string().trim().max(120).optional().default(""),
  guardianPhone: z.string().trim().max(40).optional().default(""),
  relation: z.string().trim().max(40).optional().default("Guardian"),
  boarding: z.enum(["DAY", "BOARDER"], "Choose day or boarder."),
});

async function classForSchool(schoolId: string, classId: string) {
  if (!classId) return null;
  const klass = await db.schoolClass.findFirst({
    where: { id: classId, schoolId },
    select: { id: true },
  });
  return klass?.id ?? null;
}

function refresh(id?: string) {
  revalidatePath("/students");
  if (id) revalidatePath(`/students/${id}`);
  revalidatePath("/");
}

export async function createStudent(
  _prev: StudentFormState | undefined,
  formData: FormData,
): Promise<StudentFormState> {
  const user = await requireCapability("students.manage");
  const school = await requireSchool();

  const parsed = studentSchema.safeParse({
    admNo: formData.get("admNo"),
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    gender: formData.get("gender"),
    classId: formData.get("classId"),
    upi: formData.get("upi"),
    guardianName: formData.get("guardianName"),
    guardianPhone: formData.get("guardianPhone"),
    relation: formData.get("relation"),
    boarding: formData.get("boarding"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const admNo = parsed.data.admNo || (await nextAdmissionNumber(school.id));
  const duplicate = await db.student.findFirst({
    where: { schoolId: school.id, admNo },
    select: { id: true },
  });
  if (duplicate) return { error: `Admission number ${admNo} is already in use.` };

  const classId = await classForSchool(school.id, parsed.data.classId);

  let studentId = "";
  try {
    const student = await db.student.create({
      data: {
        schoolId: school.id,
        admNo,
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        gender: parsed.data.gender,
        classId,
        upi: parsed.data.upi,
        guardianName: parsed.data.guardianName,
        guardianPhone: parsed.data.guardianPhone,
        relation: parsed.data.relation,
        boarding: parsed.data.boarding,
      },
    });
    studentId = student.id;
  } catch (error) {
    console.error("create student failed", error);
    return { error: "The learner could not be admitted. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "student.created",
    entityType: "student",
    entityId: studentId,
    summary: `Admitted ${parsed.data.firstName} ${parsed.data.lastName} (${admNo})`,
  });

  refresh(studentId);
  redirect(`/students/${studentId}?admitted=1`);
}

export async function updateStudent(
  _prev: StudentFormState | undefined,
  formData: FormData,
): Promise<StudentFormState> {
  const user = await requireCapability("students.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  const existing = await db.student.findFirst({ where: { id, schoolId: school.id } });
  if (!existing) return { error: "Learner not found." };

  const parsed = studentSchema.safeParse({
    admNo: formData.get("admNo"),
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName"),
    gender: formData.get("gender"),
    classId: formData.get("classId"),
    upi: formData.get("upi"),
    guardianName: formData.get("guardianName"),
    guardianPhone: formData.get("guardianPhone"),
    relation: formData.get("relation"),
    boarding: formData.get("boarding"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const admNo = parsed.data.admNo || existing.admNo;
  const duplicate = await db.student.findFirst({
    where: { schoolId: school.id, admNo, id: { not: id } },
    select: { id: true },
  });
  if (duplicate) return { error: `Admission number ${admNo} is already in use.` };

  const classId = await classForSchool(school.id, parsed.data.classId);

  try {
    await db.student.update({
      where: { id },
      data: {
        admNo,
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        gender: parsed.data.gender,
        classId,
        upi: parsed.data.upi,
        guardianName: parsed.data.guardianName,
        guardianPhone: parsed.data.guardianPhone,
        relation: parsed.data.relation,
        boarding: parsed.data.boarding,
      },
    });
  } catch (error) {
    console.error("update student failed", error);
    return { error: "The learner's details could not be saved. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "student.updated",
    entityType: "student",
    entityId: id,
    summary: `Updated ${parsed.data.firstName} ${parsed.data.lastName} (${admNo})`,
  });

  refresh(id);
  redirect(`/students/${id}?updated=1`);
}

export async function changeStudentStatus(formData: FormData) {
  const user = await requireCapability("students.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  if (!STUDENT_STATUSES.includes(status as StudentStatusValue)) {
    redirect("/students?error=Unknown%20status.");
  }

  const student = await db.student.findFirst({ where: { id, schoolId: school.id } });
  if (!student) redirect("/students?error=Learner%20not%20found.");

  await db.student.update({
    where: { id },
    data: { status: status as StudentStatusValue },
  });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "student.status.changed",
    entityType: "student",
    entityId: id,
    summary: `Marked ${student.firstName} ${student.lastName} as ${STUDENT_STATUS_LABELS[status as StudentStatusValue].toLowerCase()}`,
    diff: { before: student.status, after: status },
  });

  refresh(id);
  redirect(`/students/${id}?status=1`);
}

export async function deleteStudent(formData: FormData) {
  const user = await requireCapability("students.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  const student = await db.student.findFirst({
    where: { id, schoolId: school.id },
    include: {
      _count: {
        select: { marks: true, charges: true, payments: true, ledgerEntries: true, attendances: true },
      },
    },
  });
  if (!student) redirect("/students?error=Learner%20not%20found.");

  const linked =
    student._count.marks +
    student._count.charges +
    student._count.payments +
    student._count.ledgerEntries +
    student._count.attendances;
  if (linked > 0) {
    redirect(
      `/students/${id}?error=${encodeURIComponent(
        "This learner has marks, fee or attendance records attached. Change their status instead of deleting the record.",
      )}`,
    );
  }

  await db.student.delete({ where: { id } });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "student.deleted",
    entityType: "student",
    entityId: id,
    summary: `Deleted ${student.firstName} ${student.lastName} (${student.admNo})`,
  });

  refresh();
  redirect("/students?deleted=1");
}
