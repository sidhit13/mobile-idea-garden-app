import { describe, expect, it } from "vitest";
import { formatDate } from "./formatTime";

describe("formatDate", () => {
  const now = new Date(2026, 9, 21, 12, 0).getTime();

  it("shows the month and day for dates this year", () => {
    const shown = formatDate(new Date(2026, 9, 13, 9, 30).getTime(), now);
    expect(shown).toContain("13");
    expect(shown).not.toContain("2026");
  });

  it("adds the year for dates from another year", () => {
    expect(formatDate(new Date(2025, 9, 13).getTime(), now)).toContain("2025");
  });
});
