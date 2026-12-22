"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { logAudit } from "@/lib/actions/audit";

const MAX_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export interface LoginState {
  error?: string;
}

export async function signIn(
  _prev: LoginState | undefined,
  formData: FormData,
): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "/");

  if (!email || !password) {
    return { error: "Enter your email address and password." };
  }

  const user = await db.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    include: { school: true },
  });

  if (!user) {
    // Keep the message generic so account existence is not disclosed.
    return { error: "Email or password is incorrect." };
  }

  if (user.status !== "ACTIVE") {
    return { error: "This account is suspended. Contact the principal." };
  }

  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    const minutes = Math.max(1, Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000));
    return { error: `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.` };
  }

  const valid = await verifyPassword(password, user.passwordHash);

  if (!valid) {
    const attempts = user.failedAttempts + 1;
    const lockedUntil =
      attempts >= MAX_ATTEMPTS ? new Date(Date.now() + LOCK_MINUTES * 60 * 1000) : null;

    await db.user.update({
      where: { id: user.id },
      data: {
        failedAttempts: lockedUntil ? 0 : attempts,
        lockedUntil,
      },
    });

    await logAudit({
      schoolId: user.schoolId,
      actorId: user.id,
      actorName: user.name,
      role: user.role,
      action: "auth.login.failed",
      entityType: "session",
      entityId: user.id,
      summary: lockedUntil
        ? `Locked the account after ${MAX_ATTEMPTS} failed sign-in attempts`
        : `Failed sign-in attempt ${attempts} of ${MAX_ATTEMPTS}`,
      outcome: "DENIED",
    });

    return {
      error: lockedUntil
        ? `Too many failed attempts. This account is locked for ${LOCK_MINUTES} minutes.`
        : `Email or password is incorrect. ${MAX_ATTEMPTS - attempts} attempt${
            MAX_ATTEMPTS - attempts === 1 ? "" : "s"
          } remaining.`,
    };
  }

  await db.user.update({
    where: { id: user.id },
    data: {
      failedAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date(),
    },
  });

  await createSession(user.id);

  await logAudit({
    schoolId: user.schoolId,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "auth.login.succeeded",
    entityType: "session",
    entityId: user.id,
    summary: "Signed in",
  });

  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/");
}
