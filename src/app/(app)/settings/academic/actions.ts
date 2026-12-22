"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";
import {
  CLASS_LEVELS,
  classDisplayName,
  paletteByKey,
} from "@/lib/domain/academic";

export interface AcademicFormState {
  error?: string;
}

function refresh() {
  revalidatePath("/settings/academic");
  revalidatePath("/settings");
  revalidatePath("/");
}

/* ------------------------------- Classes ------------------------------- */

const classSchema = z.object({
  level: z.enum(CLASS_LEVELS, "Choose a class level."),
  stream: z.string().trim().max(30, "Keep the stream under 30 characters.").optional().default(""),
  room: z.string().trim().max(30, "Keep the room under 30 characters.").optional().default(""),
  capacity: z.coerce.number().int().min(1, "Capacity must be at least 1.").max(200, "Capacity looks too high."),
  classTeacherId: z.string().trim().optional().default(""),
});

async function teacherForSchool(schoolId: string, staffId: string) {
  if (!staffId) return null;
  const staff = await db.staffMember.findFirst({
    where: { id: staffId, schoolId },
    select: { id: true },
  });
  return staff?.id ?? null;
}

export async function createClass(
  _prev: AcademicFormState | undefined,
  formData: FormData,
): Promise<AcademicFormState> {
  const user = await requireCapability("academic.manage");
  const school = await requireSchool();

  const parsed = classSchema.safeParse({
    level: formData.get("level"),
    stream: formData.get("stream"),
    room: formData.get("room"),
    capacity: formData.get("capacity"),
    classTeacherId: formData.get("classTeacherId"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const name = classDisplayName(parsed.data.level, parsed.data.stream);
  const existing = await db.schoolClass.findFirst({
    where: { schoolId: school.id, name },
    select: { id: true },
  });
  if (existing) return { error: `${name} already exists.` };

  const classTeacherId = await teacherForSchool(school.id, parsed.data.classTeacherId);

  let classId = "";
  try {
    const created = await db.schoolClass.create({
      data: {
        schoolId: school.id,
        name,
        level: parsed.data.level,
        stream: parsed.data.stream,
        room: parsed.data.room,
        capacity: parsed.data.capacity,
        classTeacherId,
      },
    });
    classId = created.id;
  } catch (error) {
    console.error("create class failed", error);
    return { error: "The class could not be saved. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "class.created",
    entityType: "class",
    entityId: classId,
    summary: `Added class ${name}`,
  });

  refresh();
  redirect("/settings/academic?class-created=1");
}

export async function updateClass(
  _prev: AcademicFormState | undefined,
  formData: FormData,
): Promise<AcademicFormState> {
  const user = await requireCapability("academic.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  const existing = await db.schoolClass.findFirst({ where: { id, schoolId: school.id } });
  if (!existing) return { error: "Class not found." };

  const parsed = classSchema.safeParse({
    level: formData.get("level"),
    stream: formData.get("stream"),
    room: formData.get("room"),
    capacity: formData.get("capacity"),
    classTeacherId: formData.get("classTeacherId"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const name = classDisplayName(parsed.data.level, parsed.data.stream);
  const duplicate = await db.schoolClass.findFirst({
    where: { schoolId: school.id, name, id: { not: id } },
    select: { id: true },
  });
  if (duplicate) return { error: `${name} already exists.` };

  const classTeacherId = await teacherForSchool(school.id, parsed.data.classTeacherId);

  try {
    await db.schoolClass.update({
      where: { id },
      data: {
        name,
        level: parsed.data.level,
        stream: parsed.data.stream,
        room: parsed.data.room,
        capacity: parsed.data.capacity,
        classTeacherId,
      },
    });
  } catch (error) {
    console.error("update class failed", error);
    return { error: "The class could not be updated. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "class.updated",
    entityType: "class",
    entityId: id,
    summary: `Updated class ${name}`,
  });

  refresh();
  redirect("/settings/academic?class-updated=1");
}

export async function deleteClass(formData: FormData) {
  const user = await requireCapability("academic.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  const klass = await db.schoolClass.findFirst({
    where: { id, schoolId: school.id },
    include: { _count: { select: { students: true, lessons: true } } },
  });
  if (!klass) redirect("/settings/academic?error=Class%20not%20found.");

  if (klass._count.students > 0) {
    redirect(
      `/settings/academic?error=${encodeURIComponent(
        `${klass.name} still has ${klass._count.students} learner${klass._count.students === 1 ? "" : "s"
        }. Move them to another class first.`,
      )}`,
    );
  }
  if (klass._count.lessons > 0) {
    redirect(
      `/settings/academic?error=${encodeURIComponent(
        `${klass.name} has timetable lessons. Remove the timetable first.`,
      )}`,
    );
  }

  await db.schoolClass.delete({ where: { id } });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "class.deleted",
    entityType: "class",
    entityId: id,
    summary: `Deleted class ${klass.name}`,
  });

  refresh();
  redirect("/settings/academic?class-deleted=1");
}

/* ------------------------------- Subjects ------------------------------- */

const subjectSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Enter a subject code.")
    .max(12, "Keep the code under 12 characters.")
    .transform((value) => value.toUpperCase()),
  name: z.string().trim().min(2, "Enter the subject name.").max(80),
  core: z.coerce.boolean().optional().default(false),
  palette: z.string().trim().optional().default("forest"),
});

export async function createSubject(
  _prev: AcademicFormState | undefined,
  formData: FormData,
): Promise<AcademicFormState> {
  const user = await requireCapability("academic.manage");
  const school = await requireSchool();

  const parsed = subjectSchema.safeParse({
    code: formData.get("code"),
    name: formData.get("name"),
    core: formData.get("core") === "on",
    palette: formData.get("palette"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const duplicate = await db.subject.findFirst({
    where: { schoolId: school.id, code: parsed.data.code },
    select: { id: true },
  });
  if (duplicate) return { error: `Subject code ${parsed.data.code} is already in use.` };

  const palette = paletteByKey(parsed.data.palette);
  let subjectId = "";
  try {
    const created = await db.subject.create({
      data: {
        schoolId: school.id,
        code: parsed.data.code,
        name: parsed.data.name,
        core: parsed.data.core,
        colorBg: palette.bg,
        colorFg: palette.fg,
      },
    });
    subjectId = created.id;
  } catch (error) {
    console.error("create subject failed", error);
    return { error: "The subject could not be saved. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "subject.created",
    entityType: "subject",
    entityId: subjectId,
    summary: `Added subject ${parsed.data.code} · ${parsed.data.name}`,
  });

  refresh();
  redirect("/settings/academic?subject-created=1");
}

export async function updateSubject(
  _prev: AcademicFormState | undefined,
  formData: FormData,
): Promise<AcademicFormState> {
  const user = await requireCapability("academic.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  const existing = await db.subject.findFirst({ where: { id, schoolId: school.id } });
  if (!existing) return { error: "Subject not found." };

  const parsed = subjectSchema.safeParse({
    code: formData.get("code"),
    name: formData.get("name"),
    core: formData.get("core") === "on",
    palette: formData.get("palette"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const duplicate = await db.subject.findFirst({
    where: { schoolId: school.id, code: parsed.data.code, id: { not: id } },
    select: { id: true },
  });
  if (duplicate) return { error: `Subject code ${parsed.data.code} is already in use.` };

  const palette = paletteByKey(parsed.data.palette);

  try {
    await db.subject.update({
      where: { id },
      data: {
        code: parsed.data.code,
        name: parsed.data.name,
        core: parsed.data.core,
        colorBg: palette.bg,
        colorFg: palette.fg,
      },
    });
  } catch (error) {
    console.error("update subject failed", error);
    return { error: "The subject could not be updated. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "subject.updated",
    entityType: "subject",
    entityId: id,
    summary: `Updated subject ${parsed.data.code} · ${parsed.data.name}`,
  });

  refresh();
  redirect("/settings/academic?subject-updated=1");
}

export async function deleteSubject(formData: FormData) {
  const user = await requireCapability("academic.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  const subject = await db.subject.findFirst({
    where: { id, schoolId: school.id },
    include: { _count: { select: { marks: true, allocations: true, lessons: true } } },
  });
  if (!subject) redirect("/settings/academic?error=Subject%20not%20found.");

  const linked = subject._count.marks + subject._count.allocations + subject._count.lessons;
  if (linked > 0) {
    redirect(
      `/settings/academic?error=${encodeURIComponent(
        `${subject.name} has marks, teacher allocations or lessons attached and cannot be deleted.`,
      )}`,
    );
  }

  await db.subject.delete({ where: { id } });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "subject.deleted",
    entityType: "subject",
    entityId: id,
    summary: `Deleted subject ${subject.code} · ${subject.name}`,
  });

  refresh();
  redirect("/settings/academic?subject-deleted=1");
}

/* ------------------------------ Grade bands ------------------------------ */

const bandSchema = z.object({
  id: z.string().min(1),
  label: z.string().trim().min(1, "Give the band a label.").max(12),
  name: z.string().trim().min(2, "Give the band a name.").max(60),
  minScore: z.coerce.number().int().min(0, "Scores start at 0.").max(100),
  maxScore: z.coerce.number().int().min(0, "Scores end at 100.").max(100),
  points: z.coerce.number().int().min(0).max(20),
});

export async function updateGradeBand(formData: FormData) {
  const user = await requireCapability("academic.manage");
  const school = await requireSchool();

  const parsed = bandSchema.safeParse({
    id: formData.get("id"),
    label: formData.get("label"),
    name: formData.get("name"),
    minScore: formData.get("minScore"),
    maxScore: formData.get("maxScore"),
    points: formData.get("points"),
  });

  if (!parsed.success) {
    redirect(
      `/settings/academic?error=${encodeURIComponent(
        parsed.error.issues[0]?.message ?? "Check the grade band.",
      )}`,
    );
  }

  if (parsed.data.minScore > parsed.data.maxScore) {
    redirect(
      `/settings/academic?error=${encodeURIComponent("The minimum score cannot exceed the maximum.")}`,
    );
  }

  const band = await db.gradeBand.findFirst({ where: { id: parsed.data.id, schoolId: school.id } });
  if (!band) redirect("/settings/academic?error=Grade%20band%20not%20found.");

  const others = await db.gradeBand.findMany({
    where: { schoolId: school.id, id: { not: parsed.data.id } },
    select: { label: true, minScore: true, maxScore: true },
  });

  const overlap = others.find(
    (other) => parsed.data.minScore <= other.maxScore && parsed.data.maxScore >= other.minScore,
  );
  if (overlap) {
    redirect(
      `/settings/academic?error=${encodeURIComponent(
        `This range overlaps ${overlap.label} (${overlap.minScore}–${overlap.maxScore}).`,
      )}`,
    );
  }

  const duplicateLabel = others.find((other) => other.label.toUpperCase() === parsed.data.label.toUpperCase());
  if (duplicateLabel) {
    redirect(`/settings/academic?error=${encodeURIComponent(`The grade band label ${parsed.data.label} already exists.`)}`);
  }

  await db.gradeBand.update({
    where: { id: parsed.data.id },
    data: {
      label: parsed.data.label,
      name: parsed.data.name,
      minScore: parsed.data.minScore,
      maxScore: parsed.data.maxScore,
      points: parsed.data.points,
    },
  });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "gradeband.updated",
    entityType: "grade-band",
    entityId: parsed.data.id,
    summary: `Updated grade band ${band.label} (${parsed.data.minScore}–${parsed.data.maxScore})`,
  });

  refresh();
  redirect("/settings/academic?grades-updated=1");
}

const createBandSchema = z.object({
  label: z.string().trim().min(1, "Give the band a label.").max(12),
  name: z.string().trim().min(2, "Give the band a name.").max(60),
  minScore: z.coerce.number().int().min(0).max(100),
  maxScore: z.coerce.number().int().min(0).max(100),
  points: z.coerce.number().int().min(0).max(20),
  color: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Choose a valid color.").optional().default("#E8F0EC"),
});

export async function createGradeBand(formData: FormData) {
  const user = await requireCapability("academic.manage");
  const school = await requireSchool();

  const parsed = createBandSchema.safeParse({
    label: formData.get("label"),
    name: formData.get("name"),
    minScore: formData.get("minScore"),
    maxScore: formData.get("maxScore"),
    points: formData.get("points"),
    color: formData.get("color") || "#E8F0EC",
  });

  if (!parsed.success) {
    redirect(`/settings/academic?error=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Check the grade band.")}`);
  }
  if (parsed.data.minScore > parsed.data.maxScore) {
    redirect(`/settings/academic?error=${encodeURIComponent("The minimum score cannot exceed the maximum.")}`);
  }

  const existing = await db.gradeBand.findMany({
    where: { schoolId: school.id },
    select: { label: true, minScore: true, maxScore: true, sortOrder: true },
  });
  if (existing.some((band) => band.label.toUpperCase() === parsed.data.label.toUpperCase())) {
    redirect(`/settings/academic?error=${encodeURIComponent(`The grade band label ${parsed.data.label} already exists.`)}`);
  }
  const overlap = existing.find(
    (band) => parsed.data.minScore <= band.maxScore && parsed.data.maxScore >= band.minScore,
  );
  if (overlap) {
    redirect(`/settings/academic?error=${encodeURIComponent(`This range overlaps ${overlap.label} (${overlap.minScore}–${overlap.maxScore}).`)}`);
  }

  const band = await db.gradeBand.create({
    data: {
      schoolId: school.id,
      label: parsed.data.label,
      name: parsed.data.name,
      minScore: parsed.data.minScore,
      maxScore: parsed.data.maxScore,
      points: parsed.data.points,
      color: parsed.data.color,
      sortOrder: existing.length ? Math.max(...existing.map((item) => item.sortOrder)) + 1 : 0,
    },
  });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "gradeband.created",
    entityType: "grade-band",
    entityId: band.id,
    summary: `Added grade band ${band.label} (${band.minScore}–${band.maxScore})`,
  });

  refresh();
  redirect("/settings/academic?grades-updated=1");
}

export async function deleteGradeBand(formData: FormData) {
  const user = await requireCapability("academic.manage");
  const school = await requireSchool();
  const id = String(formData.get("id") || "");
  if (!id) redirect("/settings/academic?error=Grade%20band%20not%20found.");

  const bands = await db.gradeBand.findMany({
    where: { schoolId: school.id },
    select: { id: true, label: true },
  });
  if (bands.length <= 1) {
    redirect(`/settings/academic?error=${encodeURIComponent("A school must keep at least one grading band.")}`);
  }

  const band = bands.find((item) => item.id === id);
  if (!band) redirect("/settings/academic?error=Grade%20band%20not%20found.");

  await db.gradeBand.delete({ where: { id: band.id } });
  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "gradeband.deleted",
    entityType: "grade-band",
    entityId: band.id,
    summary: `Removed grade band ${band.label}`,
  });

  refresh();
  redirect("/settings/academic?grades-updated=1");
}

/* ---------------------------- Assessment Weights ---------------------------- */

const assessmentWeightSchema = z.object({
  CAT: z.coerce.number().int().min(0).max(100),
  MID_TERM: z.coerce.number().int().min(0).max(100),
  END_TERM: z.coerce.number().int().min(0).max(100),
  MOCK: z.coerce.number().int().min(0).max(100),
});

export async function updateAssessmentWeights(formData: FormData) {
  const user = await requireCapability("academic.manage");
  const school = await requireSchool();

  const parsed = assessmentWeightSchema.safeParse({
    CAT: formData.get("CAT"),
    MID_TERM: formData.get("MID_TERM"),
    END_TERM: formData.get("END_TERM"),
    MOCK: formData.get("MOCK"),
  });

  if (!parsed.success) {
    redirect(`/settings/academic?error=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Check assessment weights.")}`);
  }

  const weights = parsed.data;
  const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0);
  if (total !== 100) {
    redirect(`/settings/academic?error=${encodeURIComponent(`Assessment weights must total 100%. Currently they total ${total}%.`)}`);
  }

  const definitions = [
    { key: "CAT", label: "Continuous Assessment", weight: weights.CAT, sortOrder: 1 },
    { key: "MID_TERM", label: "Mid-Term Assessment", weight: weights.MID_TERM, sortOrder: 2 },
    { key: "END_TERM", label: "End-Term Examination", weight: weights.END_TERM, sortOrder: 3 },
    { key: "MOCK", label: "Mock Examination", weight: weights.MOCK, sortOrder: 4 },
  ];

  await db.$transaction(async (tx) => {
    for (const definition of definitions) {
      await tx.assessmentWeight.upsert({
        where: { schoolId_key: { schoolId: school.id, key: definition.key } },
        create: { schoolId: school.id, ...definition },
        update: { label: definition.label, weight: definition.weight, sortOrder: definition.sortOrder },
      });
    }
  });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "assessment_weights.updated",
    entityType: "academic-settings",
    entityId: school.id,
    summary: `Updated assessment weights: CAT ${weights.CAT}%, Mid-Term ${weights.MID_TERM}%, End-Term ${weights.END_TERM}%, Mock ${weights.MOCK}%`,
  });

  refresh();
  redirect("/settings/academic?weights-updated=1");
}
