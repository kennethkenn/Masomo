import { describe, it, expect } from "vitest";
import { clashMessage, findTermClash, parseTermDates } from "@/lib/domain/terms";

const iso = (value: string) => new Date(`${value}T00:00:00.000Z`);

describe("parseTermDates", () => {
  it("parses valid date-only values as UTC midnight", () => {
    const result = parseTermDates({
      opens: "2027-01-04",
      closes: "2027-04-09",
      nextTermStarts: "2027-05-03",
    });

    expect("error" in result).toBe(false);
    if ("error" in result) return;
    expect(result.opens.toISOString()).toBe("2027-01-04T00:00:00.000Z");
    expect(result.closes.toISOString()).toBe("2027-04-09T00:00:00.000Z");
    expect(result.nextTermStarts?.toISOString()).toBe("2027-05-03T00:00:00.000Z");
  });

  it("rejects impossible dates instead of normalising them", () => {
    expect(parseTermDates({ opens: "2027-02-31", closes: "2027-04-09" })).toEqual({
      error: "Enter valid term dates.",
    });
  });

  it("rejects a closing date on or before the opening date", () => {
    expect(parseTermDates({ opens: "2027-04-09", closes: "2027-04-09" })).toEqual({
      error: "The closing date must come after the opening date.",
    });
    expect(parseTermDates({ opens: "2027-04-10", closes: "2027-04-09" })).toEqual({
      error: "The closing date must come after the opening date.",
    });
  });

  it("rejects a next term starting before this term closes", () => {
    expect(
      parseTermDates({
        opens: "2027-01-04",
        closes: "2027-04-09",
        nextTermStarts: "2027-04-09",
      }),
    ).toEqual({ error: "The next term should start after this term closes." });
  });
});

describe("findTermClash", () => {
  const existing = [
    { id: "t1", label: "Term 1", year: 2027, opens: iso("2027-01-04"), closes: iso("2027-04-09") },
    { id: "t2", label: "Term 2", year: 2027, opens: iso("2027-05-03"), closes: iso("2027-08-13") },
  ];

  it("detects a range overlapping the middle of an existing term", () => {
    const clash = findTermClash(
      { opens: iso("2027-02-01"), closes: iso("2027-02-28") },
      existing,
    );
    expect(clash?.label).toBe("Term 1");
  });

  it("treats shared boundary dates as a clash", () => {
    expect(
      findTermClash({ opens: iso("2027-04-09"), closes: iso("2027-04-20") }, existing)?.id,
    ).toBe("t1");
    expect(
      findTermClash({ opens: iso("2027-04-20"), closes: iso("2027-05-03") }, existing)?.id,
    ).toBe("t2");
  });

  it("allows non-overlapping dates with a clear gap", () => {
    expect(
      findTermClash({ opens: iso("2027-04-10"), closes: iso("2027-05-02") }, existing),
    ).toBeNull();
  });

  it("ignores the term being edited", () => {
    expect(
      findTermClash(
        { opens: iso("2027-01-04"), closes: iso("2027-04-09") },
        existing,
        "t1",
      ),
    ).toBeNull();
  });

  it("builds a helpful clash message", () => {
    expect(clashMessage(existing[0])).toContain("Term 1 2027");
  });
});
