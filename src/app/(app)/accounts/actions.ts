"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { getSession, destroySession } from "@/lib/auth/session";
import { hashPassword, passwordProblem } from "@/lib/auth/password";
import { logAudit } from "@/lib/actions/audit";
import { ROLE_LABELS } from "@/lib/rbac";

export interface AccountFormState {
  error?: string;
  success?: string;
}

const roleEnum = z.enum(["PRINCIPAL", "DOS", "BURSAR", "TEACHER"], "Choose a role.");
const statusEnum = z.enum(["ACTIVE", "SUSPENDED"], "Choose a status.");

const accountSchema = z.object({
  name: z.string().trim().min(2, "Enter the person's full name.").max(120),
  email: z.email("Enter a valid email address.").max(120),
  role: roleEnum,
  status: statusEnum,
  staffId: z.string().trim().optional().default(""),
  mustChangePassword: z.coerce.boolean().optional().default(false),
  password: z.string().optional().default(""),
  confirmPassword: z.string().optional().default(""),
});

function refresh(id?: string) {
  revalidatePath("/accounts");
  if (id) revalidatePath(`/accounts/${id}`);
  revalidatePath("/staff");
  revalidatePath("/", "layout");
}

async function activePrincipalCount(schoolId: string, excludeId?: string) {
  return db.user.count({
    where: {
      schoolId,
      role: "PRINCIPAL",
      status: "ACTIVE",
      id: excludeId ? { not: excludeId } : undefined,
    },
  });
}

async function staffForSchool(schoolId: string, staffId: string, userId?: string) {
  if (!staffId) return null;
  const staff = await db.staffMember.findFirst({
    where: { id: staffId, schoolId },
    include: { user: { select: { id: true } } },
  });
  if (!staff) return null;
  if (staff.user && staff.user.id !== userId) return null;
  return staff.id;
}

export async function createAccount(
  _prev: AccountFormState | undefined,
  formData: FormData,
): Promise<AccountFormState> {
  const actor = await requireCapability("accounts.manage");
  const school = await requireSchool();

  const parsed = accountSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    role: formData.get("role"),
    status: "ACTIVE",
    staffId: formData.get("staffId"),
    mustChangePassword: formData.get("mustChangePassword") === "on",
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  if (parsed.data.password !== parsed.data.confirmPassword) {
    return { error: "The passwords do not match." };
  }
  const problem = passwordProblem(parsed.data.password);
  if (problem) return { error: problem };

  const email = parsed.data.email.toLowerCase();
  const duplicate = await db.user.findFirst({
    where: { schoolId: school.id, email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });
  if (duplicate) return { error: "An account with that email already exists." };

  const staffId = await staffForSchool(school.id, parsed.data.staffId);
  if (parsed.data.staffId && !staffId) {
    return { error: "That staff member already has a different login account." };
  }

  let userId = "";
  try {
    const created = await db.user.create({
      data: {
        schoolId: school.id,
        name: parsed.data.name,
        email,
        role: parsed.data.role,
        passwordHash: await hashPassword(parsed.data.password),
        mustChangePassword: parsed.data.mustChangePassword,
        staffId,
      },
    });
    userId = created.id;
  } catch (error) {
    console.error("create account failed", error);
    return { error: "The account could not be created. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: actor.id,
    actorName: actor.name,
    role: actor.role,
    action: "account.created",
    entityType: "user",
    entityId: userId,
    summary: `Created a ${ROLE_LABELS[parsed.data.role]} account for ${parsed.data.name}`,
  });

  refresh(userId);
  redirect(`/accounts/${userId}?created=1`);
}

export async function updateAccount(
  _prev: AccountFormState | undefined,
  formData: FormData,
): Promise<AccountFormState> {
  const actor = await requireCapability("accounts.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  const existing = await db.user.findFirst({ where: { id, schoolId: school.id } });
  if (!existing) return { error: "Account not found." };

  const parsed = accountSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    role: formData.get("role"),
    status: formData.get("status"),
    staffId: formData.get("staffId"),
    mustChangePassword: false,
    password: "",
    confirmPassword: "",
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const email = parsed.data.email.toLowerCase();
  const duplicate = await db.user.findFirst({
    where: { schoolId: school.id, email: { equals: email, mode: "insensitive" }, id: { not: id } },
    select: { id: true },
  });
  if (duplicate) return { error: "An account with that email already exists." };

  if (id === actor.id && (parsed.data.role !== "PRINCIPAL" || parsed.data.status !== "ACTIVE")) {
    return { error: "You cannot remove your own principal access." };
  }

  const losingPrincipal =
    existing.role === "PRINCIPAL" &&
    existing.status === "ACTIVE" &&
    (parsed.data.role !== "PRINCIPAL" || parsed.data.status !== "ACTIVE");
  if (losingPrincipal && (await activePrincipalCount(school.id, id)) === 0) {
    return { error: "The school needs at least one active principal." };
  }

  const staffId = await staffForSchool(school.id, parsed.data.staffId, id);
  if (parsed.data.staffId && !staffId) {
    return { error: "That staff member already has a different login account." };
  }

  try {
    await db.user.update({
      where: { id },
      data: {
        name: parsed.data.name,
        email,
        role: parsed.data.role,
        status: parsed.data.status,
        staffId,
      },
    });
  } catch (error) {
    console.error("update account failed", error);
    return { error: "The account could not be updated. Try again." };
  }

  // Suspending an account must end its active sessions immediately.
  if (parsed.data.status === "SUSPENDED") {
    await db.session.deleteMany({ where: { userId: id } });
  }

  await logAudit({
    schoolId: school.id,
    actorId: actor.id,
    actorName: actor.name,
    role: actor.role,
    action: "account.updated",
    entityType: "user",
    entityId: id,
    summary: `Updated the account for ${parsed.data.name}`,
    diff: {
      before: { role: existing.role, status: existing.status, email: existing.email },
      after: { role: parsed.data.role, status: parsed.data.status, email },
    },
  });

  refresh(id);
  return { success: "Account updated." };
}

const passwordSchema = z
  .object({
    id: z.string().min(1),
    newPassword: z.string().min(1, "Choose a new password."),
    confirmPassword: z.string().min(1, "Confirm the new password."),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "The passwords do not match.",
    path: ["confirmPassword"],
  });

export async function resetAccountPassword(
  _prev: AccountFormState | undefined,
  formData: FormData,
): Promise<AccountFormState> {
  const actor = await requireCapability("accounts.manage");
  const school = await requireSchool();

  const parsed = passwordSchema.safeParse({
    id: formData.get("id"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the password." };
  }

  const problem = passwordProblem(parsed.data.newPassword);
  if (problem) return { error: problem };

  const target = await db.user.findFirst({ where: { id: parsed.data.id, schoolId: school.id } });
  if (!target) return { error: "Account not found." };

  await db.user.update({
    where: { id: target.id },
    data: {
      passwordHash: await hashPassword(parsed.data.newPassword),
      mustChangePassword: true,
      failedAttempts: 0,
      lockedUntil: null,
    },
  });

  const session = await getSession();
  await db.session.deleteMany({
    where: { userId: target.id, id: { not: session?.id ?? "" } },
  });

  await logAudit({
    schoolId: school.id,
    actorId: actor.id,
    actorName: actor.name,
    role: actor.role,
    action: "account.password.reset",
    entityType: "user",
    entityId: target.id,
    summary: `Reset the password for ${target.name}`,
  });

  refresh(target.id);
  return {
    success: `Password reset for ${target.name}. They must change it at next sign-in.`,
  };
}

export async function revokeAccountSessions(formData: FormData) {
  const actor = await requireCapability("accounts.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  const target = await db.user.findFirst({ where: { id, schoolId: school.id } });
  if (!target) redirect("/accounts?error=Account%20not%20found.");

  const self = id === actor.id;
  await db.session.deleteMany({ where: { userId: id } });

  await logAudit({
    schoolId: school.id,
    actorId: actor.id,
    actorName: actor.name,
    role: actor.role,
    action: "account.sessions.revoked",
    entityType: "user",
    entityId: id,
    summary: self ? "Signed out every device" : `Signed ${target.name} out of every device`,
  });

  if (self) {
    await destroySession();
    redirect("/login");
  }

  refresh(id);
  redirect(`/accounts/${id}?sessions=1`);
}

export async function deleteAccount(formData: FormData) {
  const actor = await requireCapability("accounts.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  const target = await db.user.findFirst({ where: { id, schoolId: school.id } });
  if (!target) redirect("/accounts?error=Account%20not%20found.");

  if (id === actor.id) {
    redirect(`/accounts/${id}?error=${encodeURIComponent("You cannot delete your own account.")}`);
  }

  if (target.role === "PRINCIPAL" && target.status === "ACTIVE") {
    if ((await activePrincipalCount(school.id, id)) === 0) {
      redirect(
        `/accounts/${id}?error=${encodeURIComponent(
          "The school needs at least one active principal.",
        )}`,
      );
    }
  }

  await db.user.delete({ where: { id } });

  await logAudit({
    schoolId: school.id,
    actorId: actor.id,
    actorName: actor.name,
    role: actor.role,
    action: "account.deleted",
    entityType: "user",
    entityId: id,
    summary: `Deleted the account for ${target.name}`,
  });

  refresh();
  redirect("/accounts?deleted=1");
}

