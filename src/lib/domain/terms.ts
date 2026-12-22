export interface ExistingTermRange {
  id?: string;
  label: string;
  year: number;
  opens: Date;
  closes: Date;
}

export interface ParsedTermDates {
  opens: Date;
  closes: Date;
  nextTermStarts: Date | null;
}

export type TermDateParseResult =
  | { error: string }
  | ParsedTermDates;

function parseDateOnly(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return null;
  // Reject impossible dates such as 2026-02-31 that Date normalises forward.
  if (date.toISOString().slice(0, 10) !== value) return null;
  return date;
}

/**
 * Parses date-only form values and validates the internal ordering of a term.
 * Dates are stored at UTC midnight so database `date` values and inclusive
 * comparisons line up regardless of the server timezone.
 */
export function parseTermDates(data: {
  opens: string;
  closes: string;
  nextTermStarts?: string | null;
}): TermDateParseResult {
  const opens = parseDateOnly(data.opens);
  const closes = parseDateOnly(data.closes);
  const nextTermStarts = data.nextTermStarts?.trim()
    ? parseDateOnly(data.nextTermStarts.trim())
    : null;

  if (!opens || !closes) {
    return { error: "Enter valid term dates." };
  }
  if (closes <= opens) {
    return { error: "The closing date must come after the opening date." };
  }
  if (data.nextTermStarts?.trim() && !nextTermStarts) {
    return { error: "Enter a valid date for the next term." };
  }
  if (nextTermStarts && nextTermStarts <= closes) {
    return { error: "The next term should start after this term closes." };
  }
  return { opens, closes, nextTermStarts };
}

/** Finds a term whose inclusive date range intersects the candidate range. */
export function findTermClash(
  candidate: { opens: Date; closes: Date },
  existing: ExistingTermRange[],
  excludeId?: string,
) {
  return (
    existing.find((term) => {
      if (excludeId && term.id === excludeId) return false;
      return term.opens <= candidate.closes && term.closes >= candidate.opens;
    }) ?? null
  );
}

export function clashMessage(clash: ExistingTermRange) {
  return `These dates overlap with ${clash.label} ${clash.year}. Terms cannot share or overlap dates — adjust the dates and try again.`;
}
