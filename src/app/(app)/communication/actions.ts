"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";
import { isScopedRole, requireModule, teacherScope } from "@/lib/rbac";
import {
  COMMUNICATION_CHANNELS,
  COMMUNICATION_AUDIENCES,
  type CommunicationChannelValue,
} from "@/lib/domain/operations";

export interface CommunicationFormState {
  error?: string;
}

const messageSchema = z.object({
  audience: z.enum(COMMUNICATION_AUDIENCES, "Choose who should receive the message."),
  classId: z.string().trim().optional().default(""),
  studentId: z.string().trim().optional().default(""),
  channel: z.enum(COMMUNICATION_CHANNELS, "Choose a communication channel."),
  subject: z.string().trim().min(3, "Enter a message subject.").max(160),
  body: z.string().trim().min(5, "Write the message body.").max(4000),
});

function refresh(studentId?: string | null) {
  revalidatePath("/communication");
  if (studentId) revalidatePath(`/students/${studentId}`);
  revalidatePath("/");
}

export async function logCommunication(
  _prev: CommunicationFormState | undefined,
  formData: FormData,
): Promise<CommunicationFormState> {
  const user = await requireCapability("communication.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "COMMUNICATION")) {
    return { error: "The Parent communication module is disabled." };
  }

  const parsed = messageSchema.safeParse({
    audience: formData.get("audience"),
    classId: formData.get("classId"),
    studentId: formData.get("studentId"),
    channel: formData.get("channel"),
    subject: formData.get("subject"),
    body: formData.get("body"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the message and try again." };
  }

  const scoped = isScopedRole(user.role);
  const scope = scoped && user.staff ? teacherScope(user.staff) : { classIds: [], subjectIds: [] };

  let classId: string | null = null;
  let studentId: string | null = null;
  let recipientCount = 0;
  let targetLabel = "";

  if (parsed.data.audience === "ALL") {
    if (scoped) {
      return { error: "Only school leaders can send an all-parent announcement." };
    }
    recipientCount = await db.student.count({
      where: { schoolId: school.id, status: "ACTIVE" },
    });
    if (!recipientCount) return { error: "There are no active learners to message." };
    targetLabel = "All parents";
  } else if (parsed.data.audience === "CLASS") {
    if (!parsed.data.classId) return { error: "Choose a class." };
    if (scoped && !scope.classIds.includes(parsed.data.classId)) {
      return { error: "You can only message parents of classes assigned to you." };
    }
    const klass = await db.schoolClass.findFirst({
      where: { id: parsed.data.classId, schoolId: school.id },
      select: { id: true, name: true },
    });
    if (!klass) return { error: "Class not found." };
    recipientCount = await db.student.count({
      where: { schoolId: school.id, classId: klass.id, status: "ACTIVE" },
    });
    if (!recipientCount) return { error: `${klass.name} has no active learners to message.` };
    classId = klass.id;
    targetLabel = klass.name;
  } else {
    if (!parsed.data.studentId) return { error: "Choose a learner." };
    const student = await db.student.findFirst({
      where: { id: parsed.data.studentId, schoolId: school.id },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        classId: true,
        guardianName: true,
        guardianPhone: true,
      },
    });
    if (!student) return { error: "Learner not found." };
    if (scoped && (!student.classId || !scope.classIds.includes(student.classId))) {
      return { error: "You can only message guardians of learners in classes assigned to you." };
    }
    studentId = student.id;
    classId = student.classId;
    recipientCount = 1;
    targetLabel = `${student.firstName} ${student.lastName}${student.guardianName ? ` (${student.guardianName})` : ""}`;
  }

  let messageId = "";
  try {
    const message = await db.parentCommunication.create({
      data: {
        schoolId: school.id,
        studentId,
        classId,
        audience: parsed.data.audience,
        channel: parsed.data.channel as CommunicationChannelValue,
        subject: parsed.data.subject,
        body: parsed.data.body,
        status: "SENT",
        recipientCount,
        sentAt: new Date(),
        createdById: user.id,
      },
    });
    messageId = message.id;
  } catch (error) {
    console.error("log communication failed", error);
    return { error: "The communication could not be recorded. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "communication.logged",
    entityType: "parent_communication",
    entityId: messageId,
    summary: `Logged ${parsed.data.channel} message to ${targetLabel} (${recipientCount} recipient${recipientCount === 1 ? "" : "s"}): ${parsed.data.subject}`,
  });

  refresh(studentId);
  redirect("/communication?sent=1");
}

export async function deleteCommunication(formData: FormData) {
  const user = await requireCapability("communication.manage");
  const school = await requireSchool();
  if (!requireModule(school.modules, "COMMUNICATION")) redirect("/forbidden");
  const id = String(formData.get("id") || "").trim();

  const message = await db.parentCommunication.findFirst({
    where: { id, schoolId: school.id },
    select: { id: true, subject: true, studentId: true },
  });
  if (!message) redirect("/communication?error=Message%20not%20found.");

  await db.parentCommunication.delete({ where: { id: message.id } });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "communication.deleted",
    entityType: "parent_communication",
    entityId: message.id,
    summary: `Deleted communication log entry: ${message.subject}`,
  });

  refresh(message.studentId);
  redirect("/communication?deleted=1");
}
