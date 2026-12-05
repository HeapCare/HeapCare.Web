import { describe, expect, it } from "vitest";
import { formatDateTimeInTimeZone } from "./dateTime";

describe("formatDateTimeInTimeZone", () => {
  it("uses the supplied hospital timezone instead of the browser timezone", () => {
    const instant = "2026-12-04T20:00:00Z";

    expect(formatDateTimeInTimeZone(instant, "Asia/Kolkata")).toContain("5 Dec 2026");
    expect(formatDateTimeInTimeZone(instant, "UTC")).toContain("4 Dec 2026");
  });

  it("keeps missing and invalid timestamps distinguishable", () => {
    expect(formatDateTimeInTimeZone(null, "Asia/Kolkata")).toBe("Not recorded");
    expect(formatDateTimeInTimeZone("not-a-timestamp", "Asia/Kolkata")).toBe("Date unavailable");
  });
});
