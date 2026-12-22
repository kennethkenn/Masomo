import { describe, it, expect } from "vitest";
import {
  can,
  ROLE_CAPABILITIES,
  ROLE_ORDER,
  isScopedRole,
  teacherScope,
  teacherWhere,
  teacherSubjectWhere,
  moduleEnabled,
  requireModule,
  type Role,
  type ModuleKey,
} from "@/lib/rbac";

describe("RBAC role matrix", () => {
  const roles: Role[] = ["PRINCIPAL", "DOS", "BURSAR", "TEACHER"];

  it("defines all four roles in order", () => {
    expect(ROLE_ORDER).toEqual(["PRINCIPAL", "DOS", "BURSAR", "TEACHER"]);
  });

  it("every role has a capabilities list", () => {
    for (const role of roles) {
      expect(Array.isArray(ROLE_CAPABILITIES[role])).toBe(true);
      expect(ROLE_CAPABILITIES[role].length).toBeGreaterThan(0);
    }
  });

  it("PRINCIPAL has all capabilities", () => {
    const allCaps = new Set(
      roles.flatMap((r) => ROLE_CAPABILITIES[r]),
    );
    for (const cap of allCaps) {
      expect(can("PRINCIPAL", cap)).toBe(true);
    }
  });

  it("BURSAR cannot manage staff or accounts", () => {
    expect(can("BURSAR", "staff.manage")).toBe(false);
    expect(can("BURSAR", "accounts.manage")).toBe(false);
    expect(can("BURSAR", "settings.manage")).toBe(false);
    expect(can("BURSAR", "audit.view")).toBe(false);
  });

  it("TEACHER cannot manage students, staff, or finance", () => {
    expect(can("TEACHER", "students.manage")).toBe(false);
    expect(can("TEACHER", "staff.manage")).toBe(false);
    expect(can("TEACHER", "finance.manage")).toBe(false);
    expect(can("TEACHER", "accounts.manage")).toBe(false);
  });

  it("TEACHER can view students and enter marks", () => {
    expect(can("TEACHER", "students.view")).toBe(true);
    expect(can("TEACHER", "marks.enter")).toBe(true);
    expect(can("TEACHER", "exams.view")).toBe(true);
  });

  it("limits attendance to Principal, DOS and Teacher", () => {
    expect(can("PRINCIPAL", "attendance.view")).toBe(true);
    expect(can("PRINCIPAL", "attendance.manage")).toBe(true);
    expect(can("DOS", "attendance.view")).toBe(true);
    expect(can("DOS", "attendance.manage")).toBe(true);
    expect(can("TEACHER", "attendance.view")).toBe(true);
    expect(can("TEACHER", "attendance.manage")).toBe(true);
    expect(can("BURSAR", "attendance.view")).toBe(false);
    expect(can("BURSAR", "attendance.manage")).toBe(false);
  });

  it("DOS can manage academics and timetable", () => {
    expect(can("DOS", "academic.manage")).toBe(true);
    expect(can("DOS", "timetable.manage")).toBe(true);
    expect(can("DOS", "terms.manage")).toBe(true);
  });

  it("splits result reports from fee reports", () => {
    expect(can("TEACHER", "reports.results")).toBe(true);
    expect(can("TEACHER", "reports.finance")).toBe(false);
    expect(can("TEACHER", "reports.overview")).toBe(false);
    expect(can("DOS", "reports.results")).toBe(true);
    expect(can("DOS", "reports.finance")).toBe(false);
    expect(can("DOS", "reports.overview")).toBe(true);
    expect(can("BURSAR", "reports.results")).toBe(false);
    expect(can("BURSAR", "reports.finance")).toBe(true);
    expect(can("BURSAR", "reports.overview")).toBe(true);
    expect(can("PRINCIPAL", "reports.results")).toBe(true);
    expect(can("PRINCIPAL", "reports.finance")).toBe(true);
  });

  it("scopes discipline, lesson plans, inventory and communication by role", () => {
    expect(can("PRINCIPAL", "discipline.manage")).toBe(true);
    expect(can("DOS", "lessonplans.manage")).toBe(true);
    expect(can("DOS", "inventory.view")).toBe(true);
    expect(can("DOS", "inventory.manage")).toBe(false);
    expect(can("BURSAR", "inventory.manage")).toBe(true);
    expect(can("BURSAR", "communication.manage")).toBe(true);
    expect(can("BURSAR", "discipline.view")).toBe(false);
    expect(can("BURSAR", "lessonplans.view")).toBe(false);
    expect(can("TEACHER", "discipline.manage")).toBe(true);
    expect(can("TEACHER", "lessonplans.manage")).toBe(true);
    expect(can("TEACHER", "communication.manage")).toBe(true);
    expect(can("TEACHER", "inventory.view")).toBe(false);
  });
});

describe("teacher scoping", () => {
  const staffWithClasses = {
    classes: [
      { classId: "class-1" },
      { classId: "class-2" },
    ],
    subjects: [
      { subjectId: "subject-1" },
      { subjectId: "subject-2" },
    ],
  };

  const staffEmpty = {
    classes: [],
    subjects: [],
  };

  it("extracts class and subject IDs from staff record", () => {
    const scope = teacherScope(staffWithClasses);
    expect(scope.classIds).toEqual(["class-1", "class-2"]);
    expect(scope.subjectIds).toEqual(["subject-1", "subject-2"]);
  });

  it("returns empty arrays for unassigned staff", () => {
    const scope = teacherScope(staffEmpty);
    expect(scope.classIds).toEqual([]);
    expect(scope.subjectIds).toEqual([]);
  });

  it("returns empty arrays for null/undefined staff", () => {
    expect(teacherScope(null)).toEqual({ classIds: [], subjectIds: [] });
    expect(teacherScope(undefined)).toEqual({ classIds: [], subjectIds: [] });
  });

  it("isScopedRole returns true only for TEACHER", () => {
    expect(isScopedRole("TEACHER")).toBe(true);
    expect(isScopedRole("PRINCIPAL")).toBe(false);
    expect(isScopedRole("DOS")).toBe(false);
    expect(isScopedRole("BURSAR")).toBe(false);
  });

  it("teacherWhere generates class filter", () => {
    expect(teacherWhere(teacherScope(staffWithClasses))).toEqual({
      classId: { in: ["class-1", "class-2"] },
    });
    expect(teacherWhere(teacherScope(staffEmpty))).toEqual({});
  });

  it("teacherSubjectWhere generates subject filter", () => {
    expect(teacherSubjectWhere(teacherScope(staffWithClasses))).toEqual({
      id: { in: ["subject-1", "subject-2"] },
    });
    expect(teacherSubjectWhere(teacherScope(staffEmpty))).toEqual({});
  });
});

describe("module gating", () => {
  const allEnabled = [
    { key: "TIMETABLE" as ModuleKey, enabled: true },
    { key: "EXAMS" as ModuleKey, enabled: true },
    { key: "FINANCE" as ModuleKey, enabled: true },
    { key: "REPORTS" as ModuleKey, enabled: true },
  ];

  const financeDisabled = [
    { key: "TIMETABLE" as ModuleKey, enabled: true },
    { key: "EXAMS" as ModuleKey, enabled: true },
    { key: "FINANCE" as ModuleKey, enabled: false },
    { key: "REPORTS" as ModuleKey, enabled: true },
  ];

  it("moduleEnabled returns true when modules undefined", () => {
    expect(moduleEnabled(undefined, "FINANCE")).toBe(true);
  });

  it("moduleEnabled returns enabled state", () => {
    expect(moduleEnabled(allEnabled, "FINANCE")).toBe(true);
    expect(moduleEnabled(financeDisabled, "FINANCE")).toBe(false);
  });

  it("requireModule returns boolean", () => {
    expect(requireModule(allEnabled, "FINANCE")).toBe(true);
    expect(requireModule(financeDisabled, "FINANCE")).toBe(false);
    expect(requireModule(undefined, "FINANCE")).toBe(true);
  });
});
