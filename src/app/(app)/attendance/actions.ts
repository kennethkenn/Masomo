"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";
import { isScopedRole, teacherScope } from "@/lib/rbac";
import {
  ATTENDANCE_STATUSES,
  isPresentStatus,
  parseAttendanceDate,
  todayInNairobi,
  type AttendanceStatusValue,
} from "@/lib/domain/attendance";

export interface AttendanceFormState {
  error?: string;
  success?: string;
}

export async function saveAttendance(
  _prev: AttendanceFormState | undefined,
  formData: FormData,
): Promise<AttendanceFormState> {
  const user = await requireCapability("attendance.manage");
  const school = await requireSchool();

  const classId = String(formData.get("classId") || "").trim();
  const dateValue = String(formData.get("date") || "").trim();
  const parsedDate = parseAttendanceDate(dateValue);
  if (!classId) return { error: "Choose a class first." };
  if (!parsedDate) return { error: "Choose a valid attendance date." };
  if (dateValue > todayInNairobi()) {
    return { error: "Attendance cannot be recorded for a future date." };
  }

  const klass = await db.schoolClass.findFirst({
    where: { id: classId, schoolId: school.id },
    select: { id: true, name: true },
  });
  if (!klass) return { error: "Class not found." };

  if (isScopedRole(user.role)) {
    const scope = teacherScope(user.staff);
    if (!scope.classIds.includes(klass.id)) {
      return { error: "You can only take attendance for classes assigned to you." };
    }
  }

  const students = await db.student.findMany({
    where: { schoolId: school.id, classId: klass.id, status: "ACTIVE" },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
    select: { id: true, firstName: true, lastName: true },
  });
  if (!students.length) return { error: "There are no active learners in this class." };

  const entries: { studentId: string; status: AttendanceStatusValue }[] = [];
  for (const student of students) {
    const raw = String(formData.get(`status_${student.id}`) || "").trim().toUpperCase();
    if (!ATTENDANCE_STATUSES.includes(raw as AttendanceStatusValue)) {
      return {
        error: `Choose a status for ${student.firstName} ${student.lastName}.`,
      };
    }
    entries.push({ studentId: student.id, status: raw as AttendanceStatusValue });
  }

  const counts = {
    present: entries.filter((entry) => entry.status === "PRESENT").length,
    absent: entries.filter((entry) => entry.status === "ABSENT").length,
    late: entries.filter((entry) => entry.status === "LATE").length,
    excused: entries.filter((entry) => entry.status === "EXCUSED").length,
  };

  try {
    await db.$transaction(async (tx) => {
      for (const entry of entries) {
        await tx.attendance.upsert({
          where: {
            studentId_date: {
              studentId: entry.studentId,
              date: parsedDate,
            },
          },
          create: {
            schoolId: school.id,
            studentId: entry.studentId,
            classId: klass.id,
            date: parsedDate,
            status: entry.status,
            recordedById: user.id,
          },
          update: {
            classId: klass.id,
            status: entry.status,
            recordedById: user.id,
          },
        });
      }

      const allRecords = await tx.attendance.findMany({
        where: { studentId: { in: entries.map((entry) => entry.studentId) } },
        select: { studentId: true, status: true },
      });
      const totals = new Map<string, { total: number; present: number }>();
      for (const record of allRecords) {
        const bucket = totals.get(record.studentId) ?? { total: 0, present: 0 };
        bucket.total += 1;
        if (isPresentStatus(record.status as AttendanceStatusValue)) bucket.present += 1;
        totals.set(record.studentId, bucket);
      }
      for (const entry of entries) {
        const bucket = totals.get(entry.studentId) ?? { total: 0, present: 0 };
        await tx.student.update({
          where: { id: entry.studentId },
          data: {
            attendanceTotal: bucket.total,
            attendancePresent: bucket.present,
          },
        });
      }
    });
  } catch (error) {
    console.error("save attendance failed", error);
    return { error: "Attendance could not be saved. Try again." };
  }

  const entryDate = `${parsedDate.getUTCFullYear()}-${String(parsedDate.getUTCMonth() + 1).padStart(2, "0")}-${String(parsedDate.getUTCDate()).padStart(2, "0")}`;
  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "attendance.recorded",
    entityType: "attendance",
    entityId: `${klass.id}:${entryDate}`,
    summary: `Recorded attendance for ${klass.name} on ${entryDate}: ${counts.present} present, ${counts.late} late, ${counts.absent} absent, ${counts.excused} excused`,
  });

  revalidatePath("/attendance");
  revalidatePath("/students", "layout");
  revalidatePath("/");
  return {
    success: `Attendance saved for ${klass.name}: ${counts.present} present, ${counts.late} late, ${counts.absent} absent, ${counts.excused} excused.`,
  };
}
