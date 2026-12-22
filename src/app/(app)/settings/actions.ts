"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";
import { DEFAULT_MODULES } from "@/lib/domain/defaults";

export interface SchoolFormState {
  error?: string;
  success?: string;
}

const optionalUrl = z
  .string()
  .trim()
  .max(300)
  .optional()
  .default("")
  .refine(
    (value) => value === "" || /^https?:\/\/[^\s]+$/i.test(value),
    "Enter a full URL starting with http:// or https://.",
  );

const schoolSchema = z.object({
  name: z.string().trim().min(2, "Enter the school name.").max(120),
  legalName: z.string().trim().max(160).optional().default(""),
  code: z.string().trim().max(40).optional().default(""),
  county: z.string().trim().max(80).optional().default(""),
  subCounty: z.string().trim().max(80).optional().default(""),
  address: z.string().trim().max(200).optional().default(""),
  phone: z.string().trim().max(40).optional().default(""),
  email: z
    .string()
    .trim()
    .max(120)
    .refine((value) => value === "" || z.email().safeParse(value).success, "Enter a valid email address."),
  website: optionalUrl,
  motto: z.string().trim().max(160).optional().default(""),
  primaryColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/, "Choose a valid brand colour."),
  logoUrl: optionalUrl,
});

export async function updateSchoolProfile(
  _prev: SchoolFormState | undefined,
  formData: FormData,
): Promise<SchoolFormState> {
  const user = await requireCapability("settings.manage");
  const school = await requireSchool();

  const parsed = schoolSchema.safeParse({
    name: formData.get("name"),
    legalName: formData.get("legalName"),
    code: formData.get("code"),
    county: formData.get("county"),
    subCounty: formData.get("subCounty"),
    address: formData.get("address"),
    phone: formData.get("phone"),
    email: formData.get("email"),
    website: formData.get("website"),
    motto: formData.get("motto"),
    primaryColor: formData.get("primaryColor"),
    logoUrl: formData.get("logoUrl"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  try {
    await db.school.update({
      where: { id: school.id },
      data: {
        ...parsed.data,
        logoUrl: parsed.data.logoUrl || null,
      },
    });
  } catch (error) {
    console.error("update school failed", error);
    return { error: "The school profile could not be saved. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "school.updated",
    entityType: "school",
    entityId: school.id,
    summary: "Updated the school profile",
  });

  revalidatePath("/settings");
  revalidatePath("/");
  revalidatePath("/", "layout");
  return { success: "School profile saved." };
}

export async function updateModules(formData: FormData) {
  const user = await requireCapability("settings.manage");
  const school = await requireSchool();

  const enabled = new Set(formData.getAll("modules").map(String));
  const changes = DEFAULT_MODULES.map((key) => ({ key, enabled: enabled.has(key) }));

  await db.$transaction(
    changes.map((change) =>
      db.moduleToggle.upsert({
        where: { schoolId_key: { schoolId: school.id, key: change.key } },
        create: { schoolId: school.id, key: change.key, enabled: change.enabled },
        update: { enabled: change.enabled },
      }),
    ),
  );

  const disabled = changes.filter((change) => !change.enabled).map((change) => change.key);

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "school.modules.updated",
    entityType: "school",
    entityId: school.id,
    summary: disabled.length
      ? `Turned off ${disabled.join(", ").toLowerCase()}`
      : "Enabled every optional module",
  });

  revalidatePath("/settings/modules");
  revalidatePath("/", "layout");
  redirect("/settings/modules?updated=1");
}
