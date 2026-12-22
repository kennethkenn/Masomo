"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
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
});

const MAX_LOGO_SIZE = 2 * 1024 * 1024;
const LOGO_DIRECTORY = path.join(process.cwd(), "uploads", "school-logos");
const LOGO_PATH_PREFIX = "/api/school-logos/";

async function saveSchoolLogo(file: File): Promise<string> {
  if (file.size > MAX_LOGO_SIZE) {
    throw new Error("Logo files must be 2 MB or smaller.");
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  let extension: string;
  if (
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    extension = "png";
  } else if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    extension = "jpg";
  } else if (
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  ) {
    extension = "webp";
  } else {
    throw new Error("Choose a valid PNG, JPEG, or WebP image.");
  }

  const filename = `${randomUUID()}.${extension}`;
  await mkdir(LOGO_DIRECTORY, { recursive: true });
  await writeFile(path.join(LOGO_DIRECTORY, filename), bytes, { flag: "wx" });
  return `${LOGO_PATH_PREFIX}${filename}`;
}

async function removeSchoolLogo(logoPath: string | null) {
  const filename = logoPath?.startsWith(LOGO_PATH_PREFIX) ? logoPath.slice(LOGO_PATH_PREFIX.length) : "";
  if (!/^[\da-f-]+\.(png|jpg|webp)$/i.test(filename)) return;
  try {
    await unlink(path.join(LOGO_DIRECTORY, filename));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.warn("Could not remove previous school logo", error);
    }
  }
}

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
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const logoFile = formData.get("logoFile");
  let newLogoPath: string | null = null;

  if (logoFile instanceof File && logoFile.size > 0) {
    try {
      newLogoPath = await saveSchoolLogo(logoFile);
    } catch (error) {
      return {
        error: error instanceof Error ? error.message : "The logo could not be uploaded. Try again.",
      };
    }
  }

  const logoPath = newLogoPath ?? (formData.get("removeLogo") === "on" ? null : school.logoPath);

  try {
    await db.school.update({
      where: { id: school.id },
      data: {
        ...parsed.data,
        logoPath,
      },
    });
  } catch (error) {
    console.error("update school failed", error);
    if (newLogoPath) await removeSchoolLogo(newLogoPath);
    return { error: "The school profile could not be saved. Try again." };
  }

  if (school.logoPath !== logoPath) await removeSchoolLogo(school.logoPath);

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
