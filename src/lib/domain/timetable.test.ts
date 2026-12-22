import { describe, expect, it } from "vitest";
import { buildTimetable, findSlotClashes, type TimetableRequirement } from "@/lib/domain/timetable";

function req(partial: Partial<TimetableRequirement> & Pick<TimetableRequirement, "classId" | "teacherId">): TimetableRequirement {
  return {
    subjectId: partial.subjectId ?? "math",
    periods: partial.periods ?? 5,
    room: partial.room ?? "",
    doubles: partial.doubles ?? 0,
    classId: partial.classId,
    teacherId: partial.teacherId,
  };
}

describe("buildTimetable", () => {
  it("never double-books a teacher across classes", () => {
    const { lessons, conflicts } = buildTimetable({
      periodsPerDay: 6,
      allowDoubles: false,
      requirements: [
        req({ classId: "a", teacherId: "ada", periods: 5, room: "Room A" }),
        req({ classId: "b", teacherId: "ada", periods: 5, room: "Room B" }),
      ],
    });

    expect(conflicts).toEqual([]);
    expect(lessons).toHaveLength(10);
    expect(findSlotClashes(lessons)).toEqual([]);
  });

  it("never puts two subjects in the same class period", () => {
    const { lessons } = buildTimetable({
      periodsPerDay: 8,
      allowDoubles: false,
      requirements: [
        req({ classId: "a", subjectId: "math", teacherId: "ada", periods: 5 }),
        req({ classId: "a", subjectId: "eng", teacherId: "ben", periods: 5 }),
      ],
    });

    expect(findSlotClashes(lessons).filter((clash) => clash.kind === "class")).toEqual([]);
  });

  it("keeps a shared room to one class at a time", () => {
    const { lessons, conflicts } = buildTimetable({
      periodsPerDay: 2,
      allowDoubles: false,
      requirements: [
        req({ classId: "a", teacherId: "ada", periods: 5, room: "Lab 1" }),
        req({ classId: "b", teacherId: "ben", periods: 5, room: "Lab 1" }),
      ],
    });

    expect(conflicts).toEqual([]);
    const roomSlots = new Set(lessons.map((lesson) => `${lesson.day}-${lesson.period}`));
    expect(roomSlots.size).toBe(lessons.length);
  });

  it("spreads a subject across different days before repeating a day", () => {
    const { lessons } = buildTimetable({
      periodsPerDay: 8,
      allowDoubles: false,
      requirements: [req({ classId: "a", teacherId: "ada", periods: 5 })],
    });

    const days = new Set(lessons.map((lesson) => lesson.day));
    expect(days.size).toBe(5);
  });

  it("respects a teacher's daily cap and reports the shortfall", () => {
    const { lessons, conflicts } = buildTimetable({
      periodsPerDay: 8,
      allowDoubles: false,
      maxPerDay: { ada: 1 },
      requirements: [req({ classId: "a", teacherId: "ada", periods: 6 })],
    });

    expect(lessons).toHaveLength(5);
    expect(conflicts).toEqual([
      expect.objectContaining({ teacherId: "ada", missing: 1 }),
    ]);
    const perDay = new Map<number, number>();
    for (const lesson of lessons) perDay.set(lesson.day, (perDay.get(lesson.day) ?? 0) + 1);
    for (const count of perDay.values()) expect(count).toBeLessThanOrEqual(1);
  });

  it("places a double as two adjacent periods and does not collide", () => {
    const { lessons, conflicts } = buildTimetable({
      periodsPerDay: 8,
      allowDoubles: true,
      requirements: [req({ classId: "a", teacherId: "ada", periods: 4, doubles: 1 })],
    });

    expect(conflicts).toEqual([]);
    expect(lessons).toHaveLength(4);
    expect(findSlotClashes(lessons)).toEqual([]);
    const byDay = new Map<number, number[]>();
    for (const lesson of lessons) {
      const periods = byDay.get(lesson.day) ?? [];
      periods.push(lesson.period);
      byDay.set(lesson.day, periods);
    }
    const doubled = [...byDay.values()].find((periods) => periods.length === 2);
    expect(doubled).toBeDefined();
    doubled!.sort((a, b) => a - b);
    expect(doubled![1] - doubled![0]).toBe(1);
  });
});
