export const CLASS_LEVELS = [
  "PP1",
  "PP2",
  "Grade 1",
  "Grade 2",
  "Grade 3",
  "Grade 4",
  "Grade 5",
  "Grade 6",
  "Grade 7",
  "Grade 8",
  "Grade 9",
  "Form 1",
  "Form 2",
  "Form 3",
  "Form 4",
] as const;

export const SUBJECT_PALETTES = [
  { key: "forest", label: "Forest", bg: "#E8F0EC", fg: "#1E4D40" },
  { key: "ocean", label: "Ocean", bg: "#E6EFF9", fg: "#1E4E8C" },
  { key: "marigold", label: "Marigold", bg: "#FBF0DC", fg: "#8A5A12" },
  { key: "plum", label: "Plum", bg: "#F1E8F6", fg: "#6B3A86" },
  { key: "clay", label: "Clay", bg: "#FBE9E4", fg: "#93402F" },
  { key: "slate", label: "Slate", bg: "#ECEFF3", fg: "#3B475A" },
] as const;

export type SubjectPalette = (typeof SUBJECT_PALETTES)[number];

export function paletteForColors(bg: string, fg: string): SubjectPalette {
  return (
    SUBJECT_PALETTES.find((palette) => palette.bg === bg && palette.fg === fg) ??
    SUBJECT_PALETTES[0]
  );
}

export function paletteByKey(key: string | null | undefined): SubjectPalette {
  return SUBJECT_PALETTES.find((palette) => palette.key === key) ?? SUBJECT_PALETTES[0];
}

export function classDisplayName(level: string, stream: string) {
  return stream ? `${level} ${stream}` : level;
}

export function gradeLabel(score: number, bands: { label: string; minScore: number; maxScore: number }[]) {
  return (
    bands.find((band) => score >= band.minScore && score <= band.maxScore)?.label ?? "—"
  );
}

export type AssessmentWeightConfig = {
  key: string;
  weight: number;
};

export type WeightedMark = {
  score: number | null;
  absent: boolean;
  maxMarks: number;
  examType: string;
};

export function assessmentWeightKey(examType: string) {
  const normalized = examType
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

  if (normalized.includes("CAT")) return "CAT";
  if (normalized.includes("MID_TERM") || normalized.includes("MIDTERM")) return "MID_TERM";
  if (normalized.includes("END_TERM") || normalized.includes("ENDTERM")) return "END_TERM";
  if (normalized.includes("MOCK")) return "MOCK";
  if (normalized.includes("ENTRY")) return "ENTRY";
  return "END_TERM";
}

export function weightedSubjectScore(
  marks: WeightedMark[],
  weights: AssessmentWeightConfig[],
) {
  const categories = assessmentCategoryScores(marks, weights);
  const weightMap = new Map(weights.map((item) => [item.key, item.weight]));
  let weightedTotal = 0;
  let configuredWeightTotal = 0;
  for (const { key, score } of categories) {
    const categoryWeight = weightMap.get(key) ?? 0;
    if (categoryWeight <= 0) continue;
    weightedTotal += score * categoryWeight;
    configuredWeightTotal += categoryWeight;
  }

  return configuredWeightTotal > 0
    ? weightedTotal / configuredWeightTotal
    : null;
}

export function assessmentCategoryScores(
  marks: WeightedMark[],
  weights: AssessmentWeightConfig[],
) {
  const weightMap = new Map(weights.map((item) => [item.key, item.weight]));
  const categories = new Map<string, number[]>();

  for (const mark of marks) {
    if (mark.absent || mark.score == null || mark.maxMarks <= 0) continue;
    const key = assessmentWeightKey(mark.examType);
    if ((weightMap.get(key) ?? 0) <= 0) continue;
    const normalized = Math.max(0, Math.min(100, (mark.score / mark.maxMarks) * 100));
    const values = categories.get(key) ?? [];
    values.push(normalized);
    categories.set(key, values);
  }

  return [...categories.entries()].map(([key, values]) => ({
    key,
    score: values.reduce((sum, value) => sum + value, 0) / values.length,
  }));
}

export function weightedStudentScore(
  marks: WeightedMark[],
  weights: AssessmentWeightConfig[],
) {
  const subjectMap = new Map<string, WeightedMark[]>();
  for (const mark of marks as Array<WeightedMark & { subjectId?: string }>) {
    const subjectId = mark.subjectId ?? "__subject__";
    const subjectMarks = subjectMap.get(subjectId) ?? [];
    subjectMarks.push(mark);
    subjectMap.set(subjectId, subjectMarks);
  }

  const scores = [...subjectMap.values()]
    .map((subjectMarks) => weightedSubjectScore(subjectMarks, weights))
    .filter((score): score is number => score != null);

  return scores.length
    ? scores.reduce((sum, score) => sum + score, 0) / scores.length
    : null;
}
