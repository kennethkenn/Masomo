export type Role = "PRINCIPAL" | "DOS" | "BURSAR" | "TEACHER";

export type ModuleKey =
  | "TIMETABLE"
  | "EXAMS"
  | "FINANCE"
  | "REPORTS"
  | "DISCIPLINE"
  | "LESSON_PLANS"
  | "INVENTORY"
  | "COMMUNICATION";

export type Capability =
  | "dashboard.view"
  | "students.view"
  | "students.manage"
  | "attendance.view"
  | "attendance.manage"
  | "discipline.view"
  | "discipline.manage"
  | "lessonplans.view"
  | "lessonplans.manage"
  | "inventory.view"
  | "inventory.manage"
  | "communication.view"
  | "communication.manage"
  | "staff.view"
  | "staff.manage"
  | "accounts.manage"
  | "terms.manage"
  | "settings.view"
  | "settings.manage"
  | "academic.manage"
  | "exams.view"
  | "exams.manage"
  | "marks.enter"
  | "finance.view"
  | "finance.manage"
  | "reports.view"
  | "reports.results"
  | "reports.finance"
  | "reports.overview"
  | "timetable.view"
  | "timetable.manage"
  | "audit.view"
  | "documents.print";

export const ROLE_ORDER: Role[] = ["PRINCIPAL", "DOS", "BURSAR", "TEACHER"];

export const ROLE_LABELS: Record<Role, string> = {
  PRINCIPAL: "Principal",
  DOS: "Director of Studies",
  BURSAR: "Bursar",
  TEACHER: "Teacher",
};

export const ROLE_SUMMARIES: Record<Role, string> = {
  PRINCIPAL: "Full oversight of academics, finance, people and school settings.",
  DOS: "Owns curriculum, assessment, timetabling and academic reporting.",
  BURSAR: "Manages billing, receipting, fee reporting and arrears follow-up.",
  TEACHER: "Sees only their own classes, subjects, lessons and marks.",
};

export const ROLE_CAPABILITIES: Record<Role, Capability[]> = {
  PRINCIPAL: [
    "dashboard.view",
    "students.view",
    "students.manage",
    "attendance.view",
    "attendance.manage",
    "discipline.view",
    "discipline.manage",
    "lessonplans.view",
    "lessonplans.manage",
    "inventory.view",
    "inventory.manage",
    "communication.view",
    "communication.manage",
    "staff.view",
    "staff.manage",
    "accounts.manage",
    "terms.manage",
    "settings.view",
    "settings.manage",
    "academic.manage",
    "exams.view",
    "exams.manage",
    "marks.enter",
    "finance.view",
    "finance.manage",
    "reports.view",
    "reports.results",
    "reports.finance",
    "reports.overview",
    "timetable.view",
    "timetable.manage",
    "audit.view",
    "documents.print",
  ],
  DOS: [
    "dashboard.view",
    "students.view",
    "attendance.view",
    "attendance.manage",
    "discipline.view",
    "discipline.manage",
    "lessonplans.view",
    "lessonplans.manage",
    "inventory.view",
    "communication.view",
    "communication.manage",
    "staff.view",
    "terms.manage",
    "settings.view",
    "academic.manage",
    "exams.view",
    "exams.manage",
    "marks.enter",
    "reports.view",
    "reports.results",
    "reports.overview",
    "timetable.view",
    "timetable.manage",
    "documents.print",
  ],
  BURSAR: [
    "dashboard.view",
    "students.view",
    "inventory.view",
    "inventory.manage",
    "communication.view",
    "communication.manage",
    "finance.view",
    "finance.manage",
    "reports.view",
    "reports.finance",
    "reports.overview",
    "documents.print",
  ],
  TEACHER: [
    "dashboard.view",
    "students.view",
    "attendance.view",
    "attendance.manage",
    "discipline.view",
    "discipline.manage",
    "lessonplans.view",
    "lessonplans.manage",
    "communication.view",
    "communication.manage",
    "exams.view",
    "exams.manage",
    "marks.enter",
    "reports.view",
    "reports.results",
    "timetable.view",
    "documents.print",
  ],
};

export function can(role: Role, capability: Capability) {
  return ROLE_CAPABILITIES[role].includes(capability);
}

export function isRole(value: string): value is Role {
  return (ROLE_ORDER as string[]).includes(value);
}

/** Teachers are narrowed to their own classes/subjects. Everyone else is school-wide. */
export function isScopedRole(role: Role) {
  return role === "TEACHER";
}

export interface TeacherScope {
  classIds: string[];
  subjectIds: string[];
}

/** Returns the classes and subjects a staff member is assigned to (empty when unassigned). */
export function teacherScope(
  staff: { classes: { classId: string }[]; subjects: { subjectId: string }[] } | null | undefined,
): TeacherScope {
  return {
    classIds: staff?.classes.map((c) => c.classId) ?? [],
    subjectIds: staff?.subjects.map((s) => s.subjectId) ?? [],
  };
}

/** Prisma `where` additions that narrow a teacher's query to their own classes/subjects. */
export function teacherWhere(scope: TeacherScope) {
  const where: Record<string, unknown> = {};
  if (scope.classIds.length) where.classId = { in: scope.classIds };
  return where;
}

export function teacherSubjectWhere(scope: TeacherScope) {
  const where: Record<string, unknown> = {};
  if (scope.subjectIds.length) where.id = { in: scope.subjectIds };
  return where;
}

export function moduleEnabled(
  modules: { key: ModuleKey; enabled: boolean }[] | undefined,
  key: ModuleKey,
) {
  if (!modules) return true;
  return modules.find((module) => module.key === key)?.enabled ?? true;
}

/** Returns true when the module is enabled; callers should redirect when false. */
export function requireModule(
  modules: { key: ModuleKey; enabled: boolean }[] | undefined,
  key: ModuleKey,
): boolean {
  return moduleEnabled(modules, key);
}
