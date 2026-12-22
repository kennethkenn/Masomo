export const STUDENT_STATUSES = ["ACTIVE", "TRANSFERRED", "WITHDRAWN", "GRADUATED"] as const;
export type StudentStatusValue = (typeof STUDENT_STATUSES)[number];

export const STUDENT_STATUS_LABELS: Record<StudentStatusValue, string> = {
  ACTIVE: "Active",
  TRANSFERRED: "Transferred",
  WITHDRAWN: "Withdrawn",
  GRADUATED: "Graduated",
};

export const STUDENT_STATUS_TONES: Record<
  StudentStatusValue,
  "success" | "info" | "warning" | "neutral"
> = {
  ACTIVE: "success",
  TRANSFERRED: "info",
  WITHDRAWN: "warning",
  GRADUATED: "neutral",
};

export const RELATIONSHIPS = ["Guardian", "Mother", "Father", "Grandparent", "Sibling", "Other"] as const;

export function studentName(student: { firstName: string; lastName: string }) {
  return `${student.firstName} ${student.lastName}`.trim();
}

export function attendanceRate(present: number, total: number) {
  if (!total) return null;
  return Math.round((present / total) * 100);
}
