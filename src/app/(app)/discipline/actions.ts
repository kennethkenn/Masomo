"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";
import { isScopedRole, requireModule, teacherScope, type Role } from "@/lib/rbac";
import { todayInNairobi } from "@/lib/domain/attendance";
import {
  DISCIPLINE_CATEGORIES,
  DISCIPLINE_SEVERITIES,
  type DisciplineSeverityValue,
} from "@/lib/domain/operations";

export interface DisciplineFormState {
  error?: string;
}

const recordSchema = z.object({
  studentId: z.string().trim().min(1, "Choose a learner."),
  incidentDate: z.string().trim().min(1, "Choose the incident date."),
  category: z.enum(DISCIPLINE_CATEGORIES, "Choose an incident category."),
  severity: z.enum(DISCIPLINE_SEVERITIES, "Choose a severity level."),
  description: z.string().trim().min(5, "Describe what happened.").max(1500),
  actionTaken: z.string().trim().max(1500).optional().default(""),
});

function parseDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

async function scopeAllowsStudent(
  user: { role: Role; staff: Parameters<typeof teacherScope>[0] },
  studentId: string,
) {
  if (!isScopedRole(user.role)) return true;
  const scope = teacherScope(user.staff);
  if (!scope.classIds.length) return false;
  const student = await db.student.findFirst({
    where: { id: studentId, classId: { in: scope.classIds } },
    select: { id: true },
  });
  return Boolean(student);
}

function refresh(studentId?: string) {
  revalidatePath("/discipline");
  if (studentId) revalidatePath(`/students/${studentId}`);
  revalidatePath("/");
}

export async function createDisciplineRecord(
  _prev: DisciplineFormState | undefined,
  formData: FormData,
): Promise<DisciplineFormState> {
  const user = await requireCapability("discipline.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "DISCIPLINE")) {
    return { error: "The Discipline module is disabled." };
  }

  const parsed = recordSchema.safeParse({
    studentId: formData.get("studentId"),
    incidentDate: formData.get("incidentDate"),
    category: formData.get("category"),
    severity: formData.get("severity"),
    description: formData.get("description"),
    actionTaken: formData.get("actionTaken"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the incident form and try again." };
  }

  const incidentDate = parseDateOnly(parsed.data.incidentDate);
  if (!incidentDate) return { error: "Choose a valid incident date." };
  if (parsed.data.incidentDate > todayInNairobi()) {
    return { error: "The incident date cannot be in the future." };
  }

  const student = await db.student.findFirst({
    where: { id: parsed.data.studentId, schoolId: school.id },
    select: { id: true, firstName: true, lastName: true, classId: true },
  });
  if (!student) return { error: "Learner not found." };
  if (!(await scopeAllowsStudent(user, student.id))) {
    return { error: "You can only record incidents for learners in classes assigned to you." };
  }

  let recordId = "";
  try {
    const record = await db.disciplineRecord.create({
      data: {
        schoolId: school.id,
        studentId: student.id,
        incidentDate,
        category: parsed.data.category,
        severity: parsed.data.severity as DisciplineSeverityValue,
        description: parsed.data.description,
        actionTaken: parsed.data.actionTaken,
        reportedById: user.id,
      },
    });
    recordId = record.id;
  } catch (error) {
    console.error("create discipline record failed", error);
    return { error: "The incident could not be saved. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "discipline.recorded",
    entityType: "discipline_record",
    entityId: recordId,
    summary: `Recorded ${parsed.data.severity.toLowerCase()} incident (${parsed.data.category}) for ${student.firstName} ${student.lastName}`,
  });

  refresh(student.id);
  redirect("/discipline?created=1");
}

async function recordForAction(formData: FormData) {
  const user = await requireCapability("discipline.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "DISCIPLINE")) redirect("/forbidden");
  const id = String(formData.get("id") || "").trim();
  const record = await db.disciplineRecord.findFirst({
    where: { id, schoolId: school.id },
    include: {
      student: { select: { id: true, firstName: true, lastName: true } },
    },
  });
  if (!record) redirect("/discipline?error=Incident%20record%20not%20found.");
  if (!(await scopeAllowsStudent(user, record.studentId))) {
    redirect("/discipline?error=You%20can%20only%20manage%20records%20for%20your%20classes.");
  }
  return { user, school, record };
}

export async function resolveDisciplineRecord(formData: FormData) {
  const { user, school, record } = await recordForAction(formData);

  await db.disciplineRecord.update({
    where: { id: record.id },
    data: { status: "RESOLVED", resolvedAt: new Date() },
  });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "discipline.resolved",
    entityType: "discipline_record",
    entityId: record.id,
    summary: `Marked discipline incident for ${record.student.firstName} ${record.student.lastName} as resolved`,
  });

  refresh(record.studentId);
  redirect("/discipline?resolved=1");
}

export async function reopenDisciplineRecord(formData: FormData) {
  const { user, school, record } = await recordForAction(formData);

  await db.disciplineRecord.update({
    where: { id: record.id },
    data: { status: "OPEN", resolvedAt: null },
  });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "discipline.reopened",
    entityType: "discipline_record",
    entityId: record.id,
    summary: `Reopened discipline incident for ${record.student.firstName} ${record.student.lastName}`,
  });

  refresh(record.studentId);
  redirect("/discipline?reopened=1");
}

export async function deleteDisciplineRecord(formData: FormData) {
  const { user, school, record } = await recordForAction(formData);

  await db.disciplineRecord.delete({ where: { id: record.id } });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "discipline.deleted",
    entityType: "discipline_record",
    entityId: record.id,
    summary: `Deleted discipline incident (${record.category}) for ${record.student.firstName} ${record.student.lastName}`,
  });

  refresh(record.studentId);
  redirect("/discipline?deleted=1");
}
