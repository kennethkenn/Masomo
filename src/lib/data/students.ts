import "server-only";

import { db } from "@/lib/db";

export async function nextAdmissionNumber(schoolId: string) {
  const year = new Date().getFullYear();
  const prefix = `ADM-${year}-`;
  const rows = await db.student.findMany({
    where: { schoolId, admNo: { startsWith: prefix } },
    select: { admNo: true },
  });
  const max = rows.reduce((highest, row) => {
    const value = Number(row.admNo.slice(prefix.length));
    return Number.isFinite(value) ? Math.max(highest, value) : highest;
  }, 0);
  return `${prefix}${String(max + 1).padStart(3, "0")}`;
}
