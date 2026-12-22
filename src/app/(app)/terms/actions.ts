"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireCapability } from "@/lib/auth/guard";
import { requireSchool } from "@/lib/data/school";
import { logAudit } from "@/lib/actions/audit";
import { deriveTermStatus } from "@/lib/domain/defaults";
import { formatDate } from "@/lib/domain/format";

export interface TermFormState {
  error?: string;
}

const termSchema = z.object({
  label: z.string().trim().min(1, "Enter a term label.").max(40, "Keep the label under 40 characters."),
  year: z.coerce.number().int().min(2000, "Enter a valid year.").max(2100, "Enter a valid year."),
  opens: z.string().min(1, "Choose the opening date."),
  closes: z.string().min(1, "Choose the closing date."),
  nextTermStarts: z.string().optional().default(""),
});

function parseDates(data: { opens: string; closes: string; nextTermStarts: string }) {
  const opens = new Date(`${data.opens}T00:00:00.000Z`);
  const closes = new Date(`${data.closes}T00:00:00.000Z`);
  const nextTermStarts = data.nextTermStarts
    ? new Date(`${data.nextTermStarts}T00:00:00.000Z`)
    : null;

  if (Number.isNaN(opens.getTime()) || Number.isNaN(closes.getTime())) {
    return { error: "Enter valid term dates." as const };
  }
  if (closes <= opens) {
    return { error: "The closing date must come after the opening date." as const };
  }
  if (nextTermStarts && Number.isNaN(nextTermStarts.getTime())) {
    return { error: "Enter a valid date for the next term." as const };
  }
  if (nextTermStarts && nextTermStarts <= closes) {
    return { error: "The next term should start after this term closes." as const };
  }
  return { opens, closes, nextTermStarts };
}

async function findOverlap(
  schoolId: string,
  opens: Date,
  closes: Date,
  excludeId?: string,
) {
  return db.term.findFirst({
    where: {
      schoolId,
      id: excludeId ? { not: excludeId } : undefined,
      opens: { lte: closes },
      closes: { gte: opens },
    },
    select: { label: true, year: true },
  });
}

function refresh() {
  revalidatePath("/terms");
  revalidatePath("/");
  revalidatePath("/", "layout");
}

export async function createTerm(
  _prev: TermFormState | undefined,
  formData: FormData,
): Promise<TermFormState> {
  const user = await requireCapability("terms.manage");
  const school = await requireSchool();

  const parsed = termSchema.safeParse({
    label: formData.get("label"),
    year: formData.get("year"),
    opens: formData.get("opens"),
    closes: formData.get("closes"),
    nextTermStarts: formData.get("nextTermStarts"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const dates = parseDates(parsed.data);
  if ("error" in dates) return { error: dates.error };

  const duplicate = await db.term.findFirst({
    where: { schoolId: school.id, year: parsed.data.year, label: parsed.data.label },
    select: { id: true },
  });
  if (duplicate) {
    return { error: `${parsed.data.label} ${parsed.data.year} already exists.` };
  }

  const overlap = await findOverlap(school.id, dates.opens, dates.closes);
  if (overlap) {
    return {
      error: `These dates overlap with ${overlap.label} ${overlap.year}. Adjust the dates and try again.`,
    };
  }

  const activeTerm = await db.term.findFirst({
    where: { schoolId: school.id, isActive: true },
    select: { id: true },
  });

  let termId = "";
  try {
    const term = await db.term.create({
      data: {
        schoolId: school.id,
        label: parsed.data.label,
        year: parsed.data.year,
        opens: dates.opens,
        closes: dates.closes,
        nextTermStarts: dates.nextTermStarts,
        status: deriveTermStatus(dates.opens, dates.closes),
        isActive: !activeTerm,
      },
    });
    termId = term.id;
  } catch (error) {
    console.error("create term failed", error);
    return { error: "The term could not be saved. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "term.created",
    entityType: "term",
    entityId: termId,
    summary: `Added ${parsed.data.label} ${parsed.data.year} (${formatDate(dates.opens)} – ${formatDate(dates.closes)})`,
  });

  refresh();
  redirect(`/terms/${termId}?created=1`);
}

export async function updateTerm(
  _prev: TermFormState | undefined,
  formData: FormData,
): Promise<TermFormState> {
  const user = await requireCapability("terms.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  if (!id) return { error: "Term not found." };

  const existing = await db.term.findFirst({ where: { id, schoolId: school.id } });
  if (!existing) return { error: "Term not found." };

  const parsed = termSchema.safeParse({
    label: formData.get("label"),
    year: formData.get("year"),
    opens: formData.get("opens"),
    closes: formData.get("closes"),
    nextTermStarts: formData.get("nextTermStarts"),
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Check the form and try again." };
  }

  const dates = parseDates(parsed.data);
  if ("error" in dates) return { error: dates.error };

  const duplicate = await db.term.findFirst({
    where: {
      schoolId: school.id,
      year: parsed.data.year,
      label: parsed.data.label,
      id: { not: id },
    },
    select: { id: true },
  });
  if (duplicate) {
    return { error: `${parsed.data.label} ${parsed.data.year} already exists.` };
  }

  const overlap = await findOverlap(school.id, dates.opens, dates.closes, id);
  if (overlap) {
    return {
      error: `These dates overlap with ${overlap.label} ${overlap.year}. Adjust the dates and try again.`,
    };
  }

  try {
    await db.term.update({
      where: { id },
      data: {
        label: parsed.data.label,
        year: parsed.data.year,
        opens: dates.opens,
        closes: dates.closes,
        nextTermStarts: dates.nextTermStarts,
        status: deriveTermStatus(dates.opens, dates.closes),
      },
    });
  } catch (error) {
    console.error("update term failed", error);
    return { error: "The term could not be updated. Try again." };
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "term.updated",
    entityType: "term",
    entityId: id,
    summary: `Updated ${parsed.data.label} ${parsed.data.year}`,
    diff: {
      before: {
        label: existing.label,
        year: existing.year,
        opens: existing.opens.toISOString(),
        closes: existing.closes.toISOString(),
        status: existing.status,
      },
      after: {
        label: parsed.data.label,
        year: parsed.data.year,
        opens: dates.opens.toISOString(),
        closes: dates.closes.toISOString(),
      },
    },
  });

  refresh();
  redirect(`/terms/${id}?updated=1`);
}

export async function activateTerm(formData: FormData) {
  const user = await requireCapability("terms.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  const term = await db.term.findFirst({ where: { id, schoolId: school.id } });
  if (!term) redirect("/terms?error=Term%20not%20found.");

  const status = deriveTermStatus(term.opens, term.closes);
  if (status === "CLOSED") {
    redirect(
      `/terms/${id}?error=${encodeURIComponent(
        "This term has already closed. Edit its closing date before activating it.",
      )}`,
    );
  }

  try {
    await db.$transaction([
      db.term.updateMany({ where: { schoolId: school.id }, data: { isActive: false } }),
      db.term.update({ where: { id }, data: { isActive: true, status } }),
    ]);
  } catch (error) {
    console.error("activate term failed", error);
    redirect(`/terms/${id}?error=${encodeURIComponent("The term could not be activated.")}`);
  }

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "term.activated",
    entityType: "term",
    entityId: id,
    summary: `Activated ${term.label} ${term.year} as the current term`,
  });

  refresh();
  redirect(`/terms/${id}?activated=1`);
}

export async function closeTerm(formData: FormData) {
  const user = await requireCapability("terms.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  const term = await db.term.findFirst({ where: { id, schoolId: school.id } });
  if (!term) redirect("/terms?error=Term%20not%20found.");

  await db.term.update({
    where: { id },
    data: { isActive: false, status: "CLOSED" },
  });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "term.closed",
    entityType: "term",
    entityId: id,
    summary: `Closed ${term.label} ${term.year}`,
  });

  refresh();
  redirect(`/terms/${id}?closed=1`);
}

export async function deleteTerm(formData: FormData) {
  const user = await requireCapability("terms.manage");
  const school = await requireSchool();

  const id = String(formData.get("id") ?? "");
  const term = await db.term.findFirst({
    where: { id, schoolId: school.id },
    include: {
      _count: {
        select: { exams: true, feeStructures: true, charges: true, payments: true, timetables: true },
      },
    },
  });

  if (!term) redirect("/terms?error=Term%20not%20found.");
  if (term.isActive) {
    redirect(
      `/terms/${id}?error=${encodeURIComponent(
        "You cannot delete the active term. Activate another term first.",
      )}`,
    );
  }

  const linked =
    term._count.exams +
    term._count.feeStructures +
    term._count.charges +
    term._count.payments +
    term._count.timetables;

  if (linked > 0) {
    redirect(
      `/terms/${id}?error=${encodeURIComponent(
        "This term has exams, fees or timetable records attached. Close it instead of deleting it.",
      )}`,
    );
  }

  await db.term.delete({ where: { id } });

  await logAudit({
    schoolId: school.id,
    actorId: user.id,
    actorName: user.name,
    role: user.role,
    action: "term.deleted",
    entityType: "term",
    entityId: id,
    summary: `Deleted ${term.label} ${term.year}`,
  });

  refresh();
  redirect("/terms?deleted=1");
}
