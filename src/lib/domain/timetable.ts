/** Monday–Friday. Period indexes are zero-based and must stay inside `periodsPerDay`. */
export const TIMETABLE_DAYS = [0, 1, 2, 3, 4] as const;

export interface TimetableRequirement {
  classId: string;
  subjectId: string;
  teacherId: string;
  periods: number;
  room: string;
  /** How many double lessons to try first. Each double uses two of `periods`. */
  doubles: number;
}

export interface BuildTimetableInput {
  periodsPerDay: number;
  allowDoubles: boolean;
  requirements: TimetableRequirement[];
  /** `0` or omitted means the teacher can take every period in the day. */
  maxPerDay?: Record<string, number>;
}

export interface ScheduledLesson {
  classId: string;
  subjectId: string;
  teacherId: string;
  day: number;
  period: number;
  length: number;
  room: string;
}

export interface ScheduleConflict {
  classId: string;
  subjectId: string;
  teacherId: string;
  missing: number;
  reason: string;
}

export interface SlotClash {
  kind: "class" | "teacher";
  id: string;
  day: number;
  period: number;
}

function slotKey(day: number, period: number) {
  return day * 100 + period;
}

function roomKey(room: string) {
  return room.trim().toLowerCase();
}

/**
 * Places lessons so a class, a teacher, and a named room never share a period.
 * Demand that does not fit is returned as a conflict instead of a double booking.
 */
export function buildTimetable(input: BuildTimetableInput): {
  lessons: ScheduledLesson[];
  conflicts: ScheduleConflict[];
} {
  const periodsPerDay = Math.max(1, Math.min(12, input.periodsPerDay));
  const classSlots = new Map<string, Set<number>>();
  const teacherSlots = new Map<string, Set<number>>();
  const roomSlots = new Map<string, Set<number>>();
  const subjectOnDay = new Map<string, number>();
  const teacherOnDay = new Map<string, number>();
  const lessons: ScheduledLesson[] = [];
  const conflicts: ScheduleConflict[] = [];

  function busy(map: Map<string, Set<number>>, id: string, key: number) {
    return map.get(id)?.has(key) ?? false;
  }

  function take(map: Map<string, Set<number>>, id: string, key: number) {
    const slots = map.get(id) ?? new Set<number>();
    slots.add(key);
    map.set(id, slots);
  }

  function canPlace(req: TimetableRequirement, day: number, start: number, length: number) {
    const cap = input.maxPerDay?.[req.teacherId] ?? 0;
    const taught = teacherOnDay.get(`${req.teacherId}|${day}`) ?? 0;
    if (cap > 0 && taught + length > cap) return false;
    const room = roomKey(req.room);
    for (let period = start; period < start + length; period += 1) {
      if (period >= periodsPerDay) return false;
      const key = slotKey(day, period);
      if (busy(classSlots, req.classId, key)) return false;
      if (busy(teacherSlots, req.teacherId, key)) return false;
      if (room && busy(roomSlots, room, key)) return false;
    }
    return true;
  }

  function place(req: TimetableRequirement, day: number, start: number, length: number) {
    const room = roomKey(req.room);
    for (let offset = 0; offset < length; offset += 1) {
      const period = start + offset;
      const key = slotKey(day, period);
      take(classSlots, req.classId, key);
      take(teacherSlots, req.teacherId, key);
      if (room) take(roomSlots, room, key);
      lessons.push({
        classId: req.classId,
        subjectId: req.subjectId,
        teacherId: req.teacherId,
        day,
        period,
        length: 1,
        room: req.room,
      });
    }
    teacherOnDay.set(
      `${req.teacherId}|${day}`,
      (teacherOnDay.get(`${req.teacherId}|${day}`) ?? 0) + length,
    );
    const subjectKey = `${req.classId}|${req.subjectId}|${day}`;
    subjectOnDay.set(subjectKey, (subjectOnDay.get(subjectKey) ?? 0) + length);
  }

  function score(req: TimetableRequirement, day: number, start: number) {
    const onDay = subjectOnDay.get(`${req.classId}|${req.subjectId}|${day}`) ?? 0;
    const teacherLoad = teacherOnDay.get(`${req.teacherId}|${day}`) ?? 0;
    let classLoad = 0;
    for (let period = 0; period < periodsPerDay; period += 1) {
      if (busy(classSlots, req.classId, slotKey(day, period))) classLoad += 1;
    }
    return -(onDay * 100) - teacherLoad * 3 - classLoad - start * 0.1;
  }

  function bestSlot(req: TimetableRequirement, length: number, allowSameDay: boolean) {
    let best: { day: number; start: number; score: number } | null = null;
    for (const day of TIMETABLE_DAYS) {
      const onDay = subjectOnDay.get(`${req.classId}|${req.subjectId}|${day}`) ?? 0;
      if (!allowSameDay && onDay > 0) continue;
      for (let start = 0; start + length <= periodsPerDay; start += 1) {
        if (!canPlace(req, day, start, length)) continue;
        const value = score(req, day, start);
        if (!best || value > best.score) best = { day, start, score: value };
      }
    }
    return best;
  }

  const teacherDemand = new Map<string, number>();
  for (const req of input.requirements) {
    teacherDemand.set(req.teacherId, (teacherDemand.get(req.teacherId) ?? 0) + Math.max(0, req.periods));
  }

  const queue = [...input.requirements].sort((a, b) => {
    const demand = (teacherDemand.get(b.teacherId) ?? 0) - (teacherDemand.get(a.teacherId) ?? 0);
    if (demand !== 0) return demand;
    return b.periods - a.periods;
  });

  for (const req of queue) {
    let remaining = Math.max(0, req.periods);
    let doublesLeft = input.allowDoubles ? Math.min(Math.max(0, req.doubles), Math.floor(remaining / 2)) : 0;

    while (doublesLeft > 0 && remaining >= 2) {
      const slot = bestSlot(req, 2, false) ?? bestSlot(req, 2, true);
      if (!slot) break;
      place(req, slot.day, slot.start, 2);
      remaining -= 2;
      doublesLeft -= 1;
    }

    while (remaining > 0) {
      const slot = bestSlot(req, 1, false) ?? bestSlot(req, 1, true);
      if (!slot) break;
      place(req, slot.day, slot.start, 1);
      remaining -= 1;
    }

    if (remaining > 0) {
      conflicts.push({
        classId: req.classId,
        subjectId: req.subjectId,
        teacherId: req.teacherId,
        missing: remaining,
        reason: `Short by ${remaining} period${remaining === 1 ? "" : "s"}. No free period left for this class and teacher.`,
      });
    }
  }

  return { lessons, conflicts };
}

/** Periods where one class or one teacher was given two lessons. */
export function findSlotClashes(
  lessons: Pick<ScheduledLesson, "classId" | "teacherId" | "day" | "period" | "length">[],
): SlotClash[] {
  const classHits = new Map<string, number>();
  const teacherHits = new Map<string, number>();

  for (const lesson of lessons) {
    const length = Math.max(1, lesson.length || 1);
    for (let offset = 0; offset < length; offset += 1) {
      const period = lesson.period + offset;
      const classKey = `${lesson.classId}|${lesson.day}|${period}`;
      const teacherKey = `${lesson.teacherId}|${lesson.day}|${period}`;
      classHits.set(classKey, (classHits.get(classKey) ?? 0) + 1);
      teacherHits.set(teacherKey, (teacherHits.get(teacherKey) ?? 0) + 1);
    }
  }

  const clashes: SlotClash[] = [];
  for (const [key, count] of classHits) {
    if (count < 2) continue;
    const [id, day, period] = key.split("|");
    clashes.push({ kind: "class", id, day: Number(day), period: Number(period) });
  }
  for (const [key, count] of teacherHits) {
    if (count < 2) continue;
    const [id, day, period] = key.split("|");
    clashes.push({ kind: "teacher", id, day: Number(day), period: Number(period) });
  }
  return clashes;
}
