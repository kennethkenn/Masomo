"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword, passwordProblem } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { logAudit } from "@/lib/actions/audit";
import { initials } from "@/lib/utils";
import {
  DEFAULT_GRADE_BANDS,
  DEFAULT_MODULES,
  deriveTermStatus,
} from "@/lib/domain/defaults";

export interface SetupState {
  error?: string;
}

const schema = z.object({
  schoolName: z.string().trim().min(2, "Enter the school name."),
  county: z.string().trim().max(80).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  schoolEmail: z.string().trim().max(120).optional().default(""),
  motto: z.string().trim().max(120).optional().default(""),
  primaryColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Choose a valid brand colour."),
  termLabel: z.string().trim().min(2, "Enter the term label."),
  year: z.coerce.number().int().min(2000).max(2100),
  opens: z.string().min(1, "Choose the term opening date."),
  closes: z.string().min(1, "Choose the term closing date."),
  nextTermStarts: z.string().optional().default(""),
  adminName: z.string().trim().min(2, "Enter the administrator's full name."),
  adminEmail: z.email("Enter a valid email address."),
  password: z.string().min(1, "Choose a password."),
  confirmPassword: z.string().min(1, "Confirm the password."),
});

export async function completeSetup(
  _prev: SetupState | undefined,
  formData: FormData,
): Promise<SetupState> {
  const parsed = schema.safeParse({
    schoolName: formData.get("schoolName"),
    county: formData.get("county"),
    phone: formData.get("phone"),
    schoolEmail: formData.get("schoolEmail"),
    motto: formData.get("motto"),
    primaryColor: formData.get("primaryColor"),
    termLabel: formData.get("termLabel"),
    year: formData.get("year"),
    opens: formData.get("opens"),
    closes: formData.get("closes"),
    nextTermStarts: formData.get("nextTermStarts"),
    adminName: formData.get("adminName"),
    adminEmail: formData.get("adminEmail"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const data = parsed.data;
  if (data.password !== data.confirmPassword) {
    return { error: "The passwords do not match." };
  }
  const problem = passwordProblem(data.password);
  if (problem) return { error: problem };

  const opens = new Date(`${data.opens}T00:00:00.000Z`);
  const closes = new Date(`${data.closes}T00:00:00.000Z`);
  if (Number.isNaN(opens.getTime()) || Number.isNaN(closes.getTime())) {
    return { error: "Enter valid term dates." };
  }
  if (closes <= opens) {
    return { error: "The term must close after it opens." };
  }

  const existing = await db.school.count();
  if (existing > 0) {
    return { error: "Setup has already been completed. Sign in instead." };
  }

  const email = data.adminEmail.toLowerCase();
  const passwordHash = await hashPassword(data.password);

  let userId = "";
  let schoolId = "";

  try {
    const result = await db.$transaction(async (tx) => {
      const school = await tx.school.create({
        data: {
          name: data.schoolName,
          county: data.county,
          phone: data.phone,
          email: data.schoolEmail,
          motto: data.motto,
          primaryColor: data.primaryColor,
          setupCompletedAt: new Date(),
        },
      });

      await tx.moduleToggle.createMany({
        data: DEFAULT_MODULES.map((key) => ({ schoolId: school.id, key, enabled: true })),
      });

      await tx.gradeBand.createMany({
        data: DEFAULT_GRADE_BANDS.map((band) => ({ ...band, schoolId: school.id })),
      });

      await tx.assessmentWeight.createMany({
        data: [
          { schoolId: school.id, key: "CAT", label: "Continuous Assessment", weight: 20, sortOrder: 1 },
          { schoolId: school.id, key: "MID_TERM", label: "Mid-Term Assessment", weight: 20, sortOrder: 2 },
          { schoolId: school.id, key: "END_TERM", label: "End-Term Examination", weight: 60, sortOrder: 3 },
          { schoolId: school.id, key: "MOCK", label: "Mock Examination", weight: 0, sortOrder: 4 },
        ],
      });

      const term = await tx.term.create({
        data: {
          schoolId: school.id,
          label: data.termLabel,
          year: data.year,
          opens,
          closes,
          nextTermStarts: data.nextTermStarts
            ? new Date(`${data.nextTermStarts}T00:00:00.000Z`)
            : null,
          status: deriveTermStatus(opens, closes),
          isActive: true,
        },
      });

      const staff = await tx.staffMember.create({
        data: {
          schoolId: school.id,
          name: data.adminName,
          initials: initials(data.adminName) || "AD",
          role: "PRINCIPAL",
          email,
          status: "ACTIVE",
        },
      });

      const user = await tx.user.create({
        data: {
          schoolId: school.id,
          email,
          passwordHash,
          name: data.adminName,
          role: "PRINCIPAL",
          staffId: staff.id,
        },
      });

      return { school, term, user };
    });

    userId = result.user.id;
    schoolId = result.school.id;

    await logAudit({
      schoolId,
      actorId: userId,
      actorName: data.adminName,
      role: "PRINCIPAL",
      action: "setup.completed",
      entityType: "school",
      entityId: schoolId,
      summary: `Created ${data.schoolName} and the first principal account`,
    });

    await createSession(userId);
  } catch (error) {
    console.error("setup failed", error);
    return { error: "Setup could not be completed. Check the database connection and try again." };
  }

  redirect("/");
}
