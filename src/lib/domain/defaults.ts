export interface GradeBandSeed {
  label: string;
  name: string;
  minScore: number;
  maxScore: number;
  points: number;
  color: string;
  sortOrder: number;
}

export const DEFAULT_GRADE_BANDS: GradeBandSeed[] = [
  {
    label: "EE",
    name: "Exceeding Expectation",
    minScore: 80,
    maxScore: 100,
    points: 4,
    color: "#DCFCE7",
    sortOrder: 1,
  },
  {
    label: "ME",
    name: "Meeting Expectation",
    minScore: 65,
    maxScore: 79,
    points: 3,
    color: "#DBEAFE",
    sortOrder: 2,
  },
  {
    label: "AE",
    name: "Approaching Expectation",
    minScore: 50,
    maxScore: 64,
    points: 2,
    color: "#FEF3C7",
    sortOrder: 3,
  },
  {
    label: "BE",
    name: "Below Expectation",
    minScore: 0,
    maxScore: 49,
    points: 1,
    color: "#FEE2E2",
    sortOrder: 4,
  },
];

export const DEFAULT_MODULES = ["TIMETABLE", "EXAMS", "FINANCE", "REPORTS"] as const;

export const TEACHING_PERIODS = [
  { period: 0, start: "08:00", end: "08:40", label: "P1" },
  { period: 1, start: "08:40", end: "09:20", label: "P2" },
  { period: 2, start: "09:20", end: "10:00", label: "P3" },
  { period: 3, start: "10:20", end: "11:00", label: "P4" },
  { period: 4, start: "11:00", end: "11:40", label: "P5" },
  { period: 5, start: "11:40", end: "12:20", label: "P6" },
  { period: 6, start: "14:00", end: "14:40", label: "P7" },
  { period: 7, start: "14:40", end: "15:20", label: "P8" },
  { period: 8, start: "15:20", end: "16:00", label: "P9" },
];

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

export function deriveTermStatus(opens: Date, closes: Date, now = new Date()) {
  if (now < opens) return "UPCOMING" as const;
  if (now > closes) return "CLOSED" as const;
  return "ACTIVE" as const;
}

export function gradeForScore(
  score: number | null,
  bands: { label: string; name: string; minScore: number; maxScore: number; points: number; color: string }[],
) {
  if (score == null) return null;
  return (
    bands.find((band) => score >= band.minScore && score <= band.maxScore) ??
    bands.find((band) => score >= band.minScore) ??
    null
  );
}
