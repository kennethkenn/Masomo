"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { destroySession, getSession, requireUser } from "@/lib/auth/session";
import { hashPassword, passwordProblem, verifyPassword } from "@/lib/auth/password";
import { logAudit } from "@/lib/actions/audit";

export async function signOut() {
  const session = await getSession();
  if (session) {
    await logAudit({
      schoolId: session.user.schoolId,
      actorId: session.user.id,
      actorName: session.user.name,
      role: session.user.role,
      action: "auth.logout",
      entityType: "session",
      entityId: session.id,
      summary: "Signed out",
    });
  }
  await destroySession();
  redirect("/login");
}

export interface PasswordState {
  error?: string;
  success?: string;
}

export async function changePassword(
  _prev: PasswordState | undefined,
  formData: FormData,
): Promise<PasswordState> {
  const user = await requireUser();
  const current = String(formData.get("currentPassword") ?? "");
  const next = String(formData.get("newPassword") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  const full = await db.user.findUnique({ where: { id: user.id } });
  if (!full) return { error: "Account not found." };

  if (!(await verifyPassword(current, full.passwordHash))) {
    return { error: "Your current password is incorrect." };
  }
  if (next !== confirm) return { error: "The new passwords do not match." };
  const problem = passwordProblem(next);
  if (problem) return { error: problem };
  if (current === next) return { error: "Choose a password you have not used before." };

  await db.user.update({
    where: { id: user.id },
    data: {
      passwordHash: await hashPassword(next),
      mustChangePassword: false,
    },
  });

  // Keep the current session, revoke every other device.
  const session = await getSession();
  await db.session.deleteMany({
    where: { userId: user.id, id: { not: session?.id ?? "" } },
  });

  await logAudit({
    schoolId: user.schoolId,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "auth.password.changed",
    entityType: "user",
    entityId: user.id,
    summary: "Changed their password",
  });

  revalidatePath("/");
  return { success: "Password updated. Other devices have been signed out." };
}

export async function revokeOtherSessions() {
  const user = await requireUser();
  const session = await getSession();
  await db.session.deleteMany({
    where: { userId: user.id, id: { not: session?.id ?? "" } },
  });
  revalidatePath("/account");
}
