"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";
import { isScopedRole, requireModule, teacherScope, type Role } from "@/lib/rbac";
import { LESSON_PLAN_STATUSES, type LessonPlanStatusValue } from "@/lib/domain/operations";

export interface LessonPlanFormState {
  error?: string;
}

const planSchema = z.object({
  termId: z.string().trim().min(1, "Choose a term."),
  classId: z.string().trim().min(1, "Choose a class."),
  subjectId: z.string().trim().min(1, "Choose a subject."),
  teacherId: z.string().trim().optional().default(""),
  week: z.coerce.number().int().min(1, "Week must be between 1 and 14.").max(14, "Week must be between 1 and 14."),
  title: z.string().trim().min(3, "Enter a lesson topic or title.").max(160),
  objectives: z.string().trim().max(2000).optional().default(""),
  activities: z.string().trim().max(3000).optional().default(""),
  resources: z.string().trim().max(1000).optional().default(""),
});

function refresh(termId?: string) {
  revalidatePath("/lesson-plans");
  if (termId) revalidatePath(`/lesson-plans?term=${termId}`);
  revalidatePath("/");
}

async function scopeAllowsPlan(
  user: { role: Role; staffId: string | null; staff: Parameters<typeof teacherScope>[0] },
  plan: { teacherId: string; classId: string; subjectId: string },
) {
  if (!isScopedRole(user.role)) return true;
  if (!user.staffId || plan.teacherId !== user.staffId) return false;
  const scope = teacherScope(user.staff);
  return scope.classIds.includes(plan.classId) && scope.subjectIds.includes(plan.subjectId);
}

export async function createLessonPlan(
  _prev: LessonPlanFormState | undefined,
  formData: FormData,
): Promise<LessonPlanFormState> {
  const user = await requireCapability("lessonplans.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "LESSON_PLANS")) {
    return { error: "The Lesson plans module is disabled." };
  }

  const parsed = planSchema.safeParse({
    termId: formData.get("termId"),
    classId: formData.get("classId"),
    subjectId: formData.get("subjectId"),
    teacherId: formData.get("teacherId"),
    week: formData.get("week"),
    title: formData.get("title"),
    objectives: formData.get("objectives"),
    activities: formData.get("activities"),
    resources: formData.get("resources"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the lesson plan and try again." };
  }

  const scoped = isScopedRole(user.role);
  const teacherId = scoped ? (user.staffId ?? "") : parsed.data.teacherId;
  if (!teacherId) {
    return { error: "Choose the teacher responsible for this lesson plan." };
  }
  if (scoped) {
    const scope = teacherScope(user.staff);
    if (!scope.classIds.includes(parsed.data.classId)) {
      return { error: "You can only plan lessons for classes assigned to you." };
    }
    if (!scope.subjectIds.includes(parsed.data.subjectId)) {
      return { error: "You can only plan lessons for subjects assigned to you." };
    }
  }

  const [term, klass, subject, teacher] = await Promise.all([
    db.term.findFirst({
      where: { id: parsed.data.termId, schoolId: school.id },
      select: { id: true, label: true, year: true },
    }),
    db.schoolClass.findFirst({
      where: { id: parsed.data.classId, schoolId: school.id },
      select: { id: true, name: true },
    }),
    db.subject.findFirst({
      where: { id: parsed.data.subjectId, schoolId: school.id },
      select: { id: true, name: true },
    }),
    db.staffMember.findFirst({
      where: { id: teacherId, schoolId: school.id, status: "ACTIVE" },
      select: { id: true, name: true },
    }),
  ]);
  if (!term) return { error: "Selected term not found." };
  if (!klass) return { error: "Selected class not found." };
  if (!subject) return { error: "Selected subject not found." };
  if (!teacher) return { error: "Selected teacher not found." };

  let planId = "";
  try {
    const plan = await db.lessonPlan.create({
      data: {
        schoolId: school.id,
        termId: term.id,
        classId: klass.id,
        subjectId: subject.id,
        teacherId: teacher.id,
        week: parsed.data.week,
        title: parsed.data.title,
        objectives: parsed.data.objectives,
        activities: parsed.data.activities,
        resources: parsed.data.resources,
      },
    });
    planId = plan.id;
  } catch (error) {
    console.error("create lesson plan failed", error);
    return { error: "The lesson plan could not be saved. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "lessonplan.created",
    entityType: "lesson_plan",
    entityId: planId,
    summary: `Created lesson plan "${parsed.data.title}" for ${klass.name} ${subject.name} (week ${parsed.data.week}, ${term.label} ${term.year})`,
  });

  refresh(term.id);
  redirect(`/lesson-plans?created=1&term=${encodeURIComponent(term.id)}`);
}

async function planForAction(formData: FormData) {
  const user = await requireCapability("lessonplans.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "LESSON_PLANS")) redirect("/forbidden");
  const id = String(formData.get("id") || "").trim();
  const plan = await db.lessonPlan.findFirst({
    where: { id, schoolId: school.id },
    include: {
      class: { select: { name: true } },
      subject: { select: { name: true } },
      term: { select: { id: true, label: true, year: true } },
    },
  });
  if (!plan) redirect("/lesson-plans?error=Lesson%20plan%20not%20found.");
  if (!(await scopeAllowsPlan(user, plan))) {
    redirect("/lesson-plans?error=You%20can%20only%20manage%20your%20own%20lesson%20plans.");
  }
  return { user, school, plan };
}

export async function updateLessonPlanStatus(formData: FormData) {
  const { user, school, plan } = await planForAction(formData);
  const target = String(formData.get("status") || "").trim() as LessonPlanStatusValue;
  if (!LESSON_PLAN_STATUSES.includes(target)) {
    redirect("/lesson-plans?error=Invalid%20lesson%20plan%20status.");
  }
  if (isScopedRole(user.role) && target === "APPROVED") {
    redirect("/lesson-plans?error=Only%20the%20DOS%20or%20Principal%20can%20approve%20lesson%20plans.");
  }
  if (isScopedRole(user.role) && plan.status === "APPROVED") {
    redirect("/lesson-plans?error=An%20approved%20lesson%20plan%20must%20be%20reopened%20by%20the%20DOS%20or%20Principal.");
  }

  await db.lessonPlan.update({
    where: { id: plan.id },
    data: { status: target },
  });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "lessonplan.status.updated",
    entityType: "lesson_plan",
    entityId: plan.id,
    summary: `Moved lesson plan "${plan.title}" (${plan.class.name} ${plan.subject.name}, week ${plan.week}) to ${target.toLowerCase()}`,
    diff: { before: plan.status, after: target },
  });

  refresh(plan.termId);
  redirect(`/lesson-plans?updated=1&term=${encodeURIComponent(plan.termId)}`);
}

export async function deleteLessonPlan(formData: FormData) {
  const { user, school, plan } = await planForAction(formData);

  await db.lessonPlan.delete({ where: { id: plan.id } });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "lessonplan.deleted",
    entityType: "lesson_plan",
    entityId: plan.id,
    summary: `Deleted lesson plan "${plan.title}" (${plan.class.name} ${plan.subject.name}, week ${plan.week})`,
  });

  refresh(plan.termId);
  redirect(`/lesson-plans?deleted=1&term=${encodeURIComponent(plan.termId)}`);
}
