"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";
import { ROLE_ORDER, ROLE_LABELS } from "@/lib/rbac";
import { STAFF_STATUSES, STAFF_STATUS_LABELS, type StaffStatusValue } from "@/lib/domain/staff";
import { initials } from "@/lib/utils";

export interface StaffFormState {
  error?: string;
}

const staffSchema = z.object({
  name: z.string().trim().min(2, "Enter the staff member's full name.").max(120),
  initials: z.string().trim().max(4).optional().default(""),
  tsc: z.string().trim().max(40).optional().default(""),
  role: z.enum(["PRINCIPAL", "DOS", "BURSAR", "TEACHER"], "Choose a role."),
  status: z.enum(STAFF_STATUSES, "Choose a status."),
  maxPerDay: z.coerce.number().int().min(0).max(12),
  phone: z.string().trim().max(40).optional().default(""),
  email: z
    .string()
    .trim()
    .max(120)
    .refine((value) => value === "" || z.email().safeParse(value).success, "Enter a valid email address."),
  joinedAt: z.string().optional().default(""),
});

function refresh(id?: string) {
  revalidatePath("/staff");
  if (id) revalidatePath(`/staff/${id}`);
  revalidatePath("/settings/academic");
  revalidatePath("/");
}

function joinedDate(value: string) {
  if (!value) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export async function createStaff(
  _prev: StaffFormState | undefined,
  formData: FormData,
): Promise<StaffFormState> {
  const user = await requireCapability("staff.manage");
  const school = await requireSchool();

  const parsed = staffSchema.safeParse({
    name: formData.get("name"),
    initials: formData.get("initials"),
    tsc: formData.get("tsc"),
    role: formData.get("role"),
    status: formData.get("status"),
    maxPerDay: formData.get("maxPerDay"),
    phone: formData.get("phone"),
    email: formData.get("email"),
    joinedAt: formData.get("joinedAt"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  let staffId = "";
  try {
    const staff = await db.staffMember.create({
      data: {
        schoolId: school.id,
        name: parsed.data.name,
        initials: (parsed.data.initials || initials(parsed.data.name) || "ST").toUpperCase(),
        tsc: parsed.data.tsc,
        role: parsed.data.role,
        status: parsed.data.status,
        maxPerDay: parsed.data.maxPerDay,
        phone: parsed.data.phone,
        email: parsed.data.email,
        joinedAt: joinedDate(parsed.data.joinedAt) ?? new Date(),
      },
    });
    staffId = staff.id;
  } catch (error) {
    console.error("create staff failed", error);
    return { error: "The staff record could not be saved. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "staff.created",
    entityType: "staff",
    entityId: staffId,
    summary: `Added ${parsed.data.name} as ${ROLE_LABELS[parsed.data.role]}`,
  });

  refresh(staffId);
  redirect(`/staff/${staffId}?created=1`);
}

export async function updateStaff(
  _prev: StaffFormState | undefined,
  formData: FormData,
): Promise<StaffFormState> {
  const user = await requireCapability("staff.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  const existing = await db.staffMember.findFirst({ where: { id, schoolId: school.id } });
  if (!existing) return { error: "Staff record not found." };

  const parsed = staffSchema.safeParse({
    name: formData.get("name"),
    initials: formData.get("initials"),
    tsc: formData.get("tsc"),
    role: formData.get("role"),
    status: formData.get("status"),
    maxPerDay: formData.get("maxPerDay"),
    phone: formData.get("phone"),
    email: formData.get("email"),
    joinedAt: formData.get("joinedAt"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  try {
    await db.staffMember.update({
      where: { id },
      data: {
        name: parsed.data.name,
        initials: (parsed.data.initials || initials(parsed.data.name) || "ST").toUpperCase(),
        tsc: parsed.data.tsc,
        role: parsed.data.role,
        status: parsed.data.status,
        maxPerDay: parsed.data.maxPerDay,
        phone: parsed.data.phone,
        email: parsed.data.email,
        ...(joinedDate(parsed.data.joinedAt) ? { joinedAt: joinedDate(parsed.data.joinedAt) } : {}),
      },
    });
  } catch (error) {
    console.error("update staff failed", error);
    return { error: "The staff record could not be updated. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "staff.updated",
    entityType: "staff",
    entityId: id,
    summary: `Updated ${parsed.data.name}`,
  });

  refresh(id);
  redirect(`/staff/${id}?updated=1`);
}

export async function setStaffAssignments(formData: FormData) {
  const user = await requireCapability("academic.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  const staff = await db.staffMember.findFirst({ where: { id, schoolId: school.id } });
  if (!staff) redirect("/staff?error=Staff%20record%20not%20found.");

  const subjectIds = formData
    .getAll("subjectIds")
    .map(String)
    .filter(Boolean);
  const classIds = formData.getAll("classIds").map(String).filter(Boolean);

  const [validSubjects, validClasses] = await Promise.all([
    db.subject.findMany({ where: { schoolId: school.id, id: { in: subjectIds } }, select: { id: true } }),
    db.schoolClass.findMany({ where: { schoolId: school.id, id: { in: classIds } }, select: { id: true } }),
  ]);

  await db.$transaction([
    db.staffSubject.deleteMany({ where: { staffId: id } }),
    db.staffClass.deleteMany({ where: { staffId: id } }),
    ...(validSubjects.length
      ? [
          db.staffSubject.createMany({
            data: validSubjects.map((subject) => ({ staffId: id, subjectId: subject.id })),
          }),
        ]
      : []),
    ...(validClasses.length
      ? [
          db.staffClass.createMany({
            data: validClasses.map((klass) => ({ staffId: id, classId: klass.id })),
          }),
        ]
      : []),
  ]);

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "staff.assignments.updated",
    entityType: "staff",
    entityId: id,
    summary: `Updated teaching assignments for ${staff.name}`,
    diff: {
      subjects: validSubjects.map((subject) => subject.id),
      classes: validClasses.map((klass) => klass.id),
    },
  });

  refresh(id);
  redirect(`/staff/${id}?assignments=1`);
}

export async function deleteStaff(formData: FormData) {
  const user = await requireCapability("staff.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  const staff = await db.staffMember.findFirst({
    where: { id, schoolId: school.id },
    include: {
      user: { select: { id: true } },
      _count: { select: { lessons: true, allocations: true, classTeacherOf: true } },
    },
  });
  if (!staff) redirect("/staff?error=Staff%20record%20not%20found.");

  if (staff.user) {
    redirect(
      `/staff/${id}?error=${encodeURIComponent(
        "This staff member has a login account. Remove the account first.",
      )}`,
    );
  }

  const linked = staff._count.lessons + staff._count.allocations + staff._count.classTeacherOf;
  if (linked > 0) {
    redirect(
      `/staff/${id}?error=${encodeURIComponent(
        "This staff member has timetable or class teacher duties. Mark them transferred or retired instead.",
      )}`,
    );
  }

  await db.staffMember.delete({ where: { id } });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "staff.deleted",
    entityType: "staff",
    entityId: id,
    summary: `Deleted staff record for ${staff.name}`,
  });

  refresh();
  redirect("/staff?deleted=1");
}
