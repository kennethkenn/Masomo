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
