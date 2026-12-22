"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";
import { requireModule } from "@/lib/rbac";

function refresh(id?: string) {
  revalidatePath("/timetable");
  if (id) revalidatePath(`/timetable/${id}`);
  revalidatePath("/");
}

export async function publishTimetable(formData: FormData) {
  const user = await requireCapability("timetable.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "TIMETABLE")) redirect("/forbidden");
  const id = String(formData.get("id") || "");

  const tt = await db.timetable.findFirst({
    where: { id, schoolId: school.id },
  });
  if (!tt) return;

  await db.timetable.update({
    where: { id },
    data: {
      status: "PUBLISHED",
      publishedAt: new Date(),
    },
  });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "timetable.published",
    entityType: "timetable",
    entityId: id,
    summary: `Published timetable version v${tt.version}`,
  });

  refresh(id);
}

export async function deleteTimetable(formData: FormData) {
  const user = await requireCapability("timetable.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "TIMETABLE")) redirect("/forbidden");
  const id = String(formData.get("id") || "");

  const tt = await db.timetable.findFirst({
    where: { id, schoolId: school.id },
  });
  if (!tt) return;

  await db.timetable.delete({
    where: { id },
  });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "timetable.deleted",
    entityType: "timetable",
    entityId: id,
    summary: `Deleted timetable version v${tt.version}`,
  });

  refresh();
  redirect("/timetable");
}

