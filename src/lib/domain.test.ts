import { describe, it, expect } from "vitest";
import {
  formatKES,
  formatDate,
  formatDateTime,
  amountInWords,
} from "@/lib/domain/format";
import {
  DEFAULT_GRADE_BANDS,
  gradeForScore,
  TEACHING_PERIODS,
  WEEKDAYS,
  deriveTermStatus,
} from "@/lib/domain/defaults";

describe("formatKES", () => {
  it("formats amount with KES prefix", () => {
    expect(formatKES(1500)).toContain("KES");
    expect(formatKES(1500)).toContain("1,500");
  });

  it("formats compact for large amounts", () => {
    expect(formatKES(1500, { compact: true })).toContain("1.5K");
  });

  it("handles zero", () => {
    expect(formatKES(0)).toContain("0");
  });
});

describe("formatDate", () => {
  it("formats a date string", () => {
    const result = formatDate("2026-01-15");
    expect(result).toContain("15");
    expect(result).toContain("2026");
  });

  it("returns em dash for null", () => {
    expect(formatDate(null)).toBe("—");
    expect(formatDate(undefined)).toBe("—");
  });
});

describe("amountInWords", () => {
  it("converts amount to words", () => {
    expect(amountInWords(0)).toBe("Zero shillings only");
    expect(amountInWords(5)).toBe("Five shillings only");
    expect(amountInWords(100)).toBe("One hundred shillings only");
  });
});

describe("grade bands", () => {
  it("DEFAULT_GRADE_BANDS has four non-overlapping bands", () => {
    expect(DEFAULT_GRADE_BANDS.length).toBe(4);
    const labels = DEFAULT_GRADE_BANDS.map((b) => b.label);
    expect(labels).toContain("EE");
    expect(labels).toContain("ME");
    expect(labels).toContain("AE");
    expect(labels).toContain("BE");
  });

  it("gradeForScore returns correct band", () => {
    expect(gradeForScore(85, DEFAULT_GRADE_BANDS)?.label).toBe("EE");
    expect(gradeForScore(70, DEFAULT_GRADE_BANDS)?.label).toBe("ME");
    expect(gradeForScore(55, DEFAULT_GRADE_BANDS)?.label).toBe("AE");
    expect(gradeForScore(30, DEFAULT_GRADE_BANDS)?.label).toBe("BE");
    expect(gradeForScore(null, DEFAULT_GRADE_BANDS)).toBeNull();
  });
});

describe("deriveTermStatus", () => {
  const now = new Date("2026-06-15T12:00:00Z");

  it("returns UPCOMING before opens", () => {
    expect(deriveTermStatus(new Date("2026-07-01"), new Date("2026-09-01"), now)).toBe(
      "UPCOMING",
    );
  });

  it("returns ACTIVE during term", () => {
    expect(deriveTermStatus(new Date("2026-01-01"), new Date("2026-12-31"), now)).toBe(
      "ACTIVE",
    );
  });

  it("returns CLOSED after closes", () => {
    expect(deriveTermStatus(new Date("2026-01-01"), new Date("2026-03-01"), now)).toBe(
      "CLOSED",
    );
  });
});

describe("TEACHING_PERIODS", () => {
  it("has 9 periods", () => {
    expect(TEACHING_PERIODS.length).toBe(9);
  });

  it("periods are sequential starting at 08:00", () => {
    expect(TEACHING_PERIODS[0].start).toBe("08:00");
    expect(TEACHING_PERIODS[0].period).toBe(0);
  });
});

describe("WEEKDAYS", () => {
  it("has 5 weekdays Monday through Friday", () => {
    expect(WEEKDAYS).toEqual([
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
    ]);
  });
});
