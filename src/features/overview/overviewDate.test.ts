import { describe, expect, it } from "vitest";
import { getBusinessDate, getTodayBusinessDate } from "./overviewDate";

describe("hospital business date", () => {
  it("uses the calendar date in the configured hospital timezone", () => {
    const instant = new Date("2026-12-03T00:30:00.000Z");

    expect(getBusinessDate(instant, "Asia/Kolkata")).toBe("2026-12-03");
    expect(getBusinessDate(instant, "America/Los_Angeles")).toBe("2026-12-02");
    expect(getBusinessDate(instant, "UTC")).toBe("2026-12-03");
  });

  it("uses the supplied current instant when calculating today's business date", () => {
    expect(getTodayBusinessDate("Asia/Kolkata", new Date("2026-12-02T19:00:00.000Z")))
      .toBe("2026-12-03");
  });

  it("falls back to the device-local date for an invalid timezone", () => {
    const instant = new Date("2026-12-03T12:00:00");
    expect(getBusinessDate(instant, "Not/A_Time_Zone")).toBe(
      [
        instant.getFullYear(),
        String(instant.getMonth() + 1).padStart(2, "0"),
        String(instant.getDate()).padStart(2, "0")
      ].join("-")
    );
  });
});
