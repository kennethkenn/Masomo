import "server-only";

import { cache } from "react";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth/session";

export const getSchool = cache(async () => {
  return db.school.findFirst({
    include: {
      modules: true,
    },
    orderBy: { createdAt: "asc" },
  });
});

export async function requireSchool() {
  const school = await getSchool();
  if (!school) redirect("/setup");
  return school;
}

export const getActiveTerm = cache(async (schoolId: string) => {
  return db.term.findFirst({
    where: { schoolId, isActive: true },
    orderBy: { opens: "desc" },
  });
});

export const getGradeBands = cache(async (schoolId: string) => {
  return db.gradeBand.findMany({
    where: { schoolId },
    orderBy: { sortOrder: "asc" },
  });
});

export async function getAppContext() {
  const user = await requireUser();
  const school = await requireSchool();
  const [term, bands] = await Promise.all([
    getActiveTerm(school.id),
    getGradeBands(school.id),
  ]);
  return { user, school, term, bands };
}

export function moduleOn(
  school: { modules: { key: string; enabled: boolean }[] },
  key: string,
) {
  return school.modules.find((module) => module.key === key)?.enabled ?? true;
}
