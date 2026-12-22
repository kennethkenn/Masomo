"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";
import { Prisma } from "@/generated/prisma/client";
import { buildTimetable, type ScheduleConflict, type TimetableRequirement } from "@/lib/domain/timetable";

export interface TimetableFormState {
  error?: string;
}

const timetableSchema = z.object({
  termId: z.string().trim().min(1, "Please choose an academic term."),
  periodsPerDay: z.coerce.number().int().min(4).max(9).default(9),
  doubleBlocks: z.coerce.boolean().optional().default(false),
});

function refresh() {
  revalidatePath("/timetable");
  revalidatePath("/");
}

export async function generateTimetable(
  _prev: TimetableFormState | undefined,
  formData: FormData,
): Promise<TimetableFormState> {
  const user = await requireCapability("timetable.manage");
  const school = await requireSchool();

  const parsed = timetableSchema.safeParse({
    termId: formData.get("termId"),
    periodsPerDay: formData.get("periodsPerDay") || 9,
    doubleBlocks: formData.get("doubleBlocks") === "on",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid configuration." };
  }

  const term = await db.term.findFirst({
    where: { id: parsed.data.termId, schoolId: school.id },
  });
  if (!term) return { error: "Academic term not found." };

  const [classes, subjects, staffMembers, allocations, staffSubjects, staffClasses] =
    await Promise.all([
      db.schoolClass.findMany({
        where: { schoolId: school.id },
        orderBy: [{ level: "asc" }, { name: "asc" }],
      }),
      db.subject.findMany({
        where: { schoolId: school.id },
        orderBy: { name: "asc" },
      }),
      db.staffMember.findMany({
        where: { schoolId: school.id, status: "ACTIVE" },
      }),
      db.allocation.findMany({
        where: { class: { schoolId: school.id } },
        include: { class: true, subject: true, teacher: true },
      }),
      db.staffSubject.findMany({
        where: { staff: { schoolId: school.id } },
      }),
      db.staffClass.findMany({
        where: { staff: { schoolId: school.id } },
      }),
    ]);

  if (classes.length === 0) {
    return { error: "No classes found. Please create at least one class under Academic Structure." };
  }
  if (subjects.length === 0) {
    return { error: "No subjects found. Please create at least one subject under Academic Structure." };
  }
  if (staffMembers.length === 0) {
    return { error: "No active staff found. Please add teaching staff under Staff Directory." };
  }

  const className = new Map(classes.map((row) => [row.id, row.name]));
  const subjectName = new Map(subjects.map((row) => [row.id, row.name]));
  const teacherName = new Map(staffMembers.map((row) => [row.id, row.name]));
  const requirements: TimetableRequirement[] = [];
  const conflicts: Array<ScheduleConflict & { className: string; subjectName: string; teacherName: string }> = [];

  function namedConflict(
    conflict: ScheduleConflict,
  ): ScheduleConflict & { className: string; subjectName: string; teacherName: string } {
    return {
      ...conflict,
      className: className.get(conflict.classId) ?? "Class",
      subjectName: subjectName.get(conflict.subjectId) ?? "Subject",
      teacherName: teacherName.get(conflict.teacherId) ?? "Unassigned",
    };
  }

  if (allocations.length > 0) {
    for (const alloc of allocations) {
      const periods = alloc.periodsPerWeek || 4;
      requirements.push({
        classId: alloc.classId,
        subjectId: alloc.subjectId,
        teacherId: alloc.teacherId,
        periods,
        room: alloc.class.room || "",
        doubles: parsed.data.doubleBlocks ? Math.max(alloc.doubleBlocks, periods >= 4 ? 1 : 0) : 0,
      });
    }
  } else {
    for (const cls of classes) {
      for (const subj of subjects) {
        const subjectTeachers = staffMembers.filter((member) =>
          staffSubjects.some((link) => link.staffId === member.id && link.subjectId === subj.id),
        );
        const teacher =
          subjectTeachers.find((member) =>
            staffClasses.some((link) => link.staffId === member.id && link.classId === cls.id),
          ) ?? subjectTeachers[0];
        const periods = subj.core ? 5 : 4;
        if (!teacher) {
          conflicts.push(
            namedConflict({
              classId: cls.id,
              subjectId: subj.id,
              teacherId: "",
              missing: periods,
              reason: "No teacher is assigned to this subject.",
            }),
          );
          continue;
        }
        requirements.push({
          classId: cls.id,
          subjectId: subj.id,
          teacherId: teacher.id,
          periods,
          room: cls.room || "",
          doubles: parsed.data.doubleBlocks && periods >= 4 ? 1 : 0,
        });
      }
    }
  }

  const maxPerDay: Record<string, number> = {};
  for (const member of staffMembers) {
    if (member.maxPerDay > 0) maxPerDay[member.id] = member.maxPerDay;
  }

  const scheduled = buildTimetable({
    periodsPerDay: parsed.data.periodsPerDay,
    allowDoubles: parsed.data.doubleBlocks,
    requirements,
    maxPerDay,
  });
  const scheduledLessons = scheduled.lessons;
  conflicts.push(...scheduled.conflicts.map(namedConflict));

  // Determine timetable version for term
  const latestForTerm = await db.timetable.findFirst({
    where: { schoolId: school.id, termId: term.id },
    orderBy: { version: "desc" },
    select: { version: true },
  });
  const version = (latestForTerm?.version ?? 0) + 1;
  const missing = conflicts.reduce((sum, conflict) => sum + conflict.missing, 0);
  const score = Math.max(0, 100 - missing * 4);

  let timetableId = "";
  try {
    const tt = await db.timetable.create({
      data: {
        schoolId: school.id,
        termId: term.id,
        version,
        status: "DRAFT",
        score,
        conflicts:
          conflicts.length > 0
            ? (conflicts as unknown as Prisma.InputJsonValue)
            : Prisma.DbNull,
        lessons: {
          create: scheduledLessons.map((l) => ({
            classId: l.classId,
            subjectId: l.subjectId,
            teacherId: l.teacherId,
            day: l.day,
            period: l.period,
            length: l.length,
            room: l.room,
          })),
        },
      },
    });
    timetableId = tt.id;
  } catch (error) {
    console.error("Timetable generation failed", error);
    return { error: "Failed to save the timetable into database. Please retry." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "timetable.generated",
    entityType: "timetable",
    entityId: timetableId,
    summary: `Generated timetable v${version} for ${term.label} ${term.year} with ${scheduledLessons.length} lessons`,
  });

  refresh();
  redirect(`/timetable/${timetableId}?created=1`);
}

