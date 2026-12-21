import { beforeEach, describe, expect, it } from "vitest";
import { setLocale } from "../i18n/localization";
import { formatDateTimeInTimeZone, formatTimeInTimeZone } from "./dateTime";

beforeEach(() => setLocale("en-IN"));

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

  it("uses the selected regional locale while retaining the hospital timezone", () => {
    setLocale("hi-IN");
    const instant = "2026-12-04T20:00:00Z";
    const expected = new Intl.DateTimeFormat("hi-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata"
    }).format(new Date(instant));

    expect(formatDateTimeInTimeZone(instant, "Asia/Kolkata")).toBe(expected);
  });
});

describe("formatTimeInTimeZone", () => {
  it("uses the hospital timezone instead of the browser timezone", () => {
    const instant = "2026-11-25T09:05:00Z";

    expect(formatTimeInTimeZone(instant, "Asia/Kolkata")).toBe("02:35 pm");
    expect(formatTimeInTimeZone(instant, "UTC")).toBe("09:05 am");
  });

  it("handles missing and invalid timestamps", () => {
    expect(formatTimeInTimeZone(null, "Asia/Kolkata")).toBe("Time unavailable");
    expect(formatTimeInTimeZone("not-a-timestamp", "Asia/Kolkata")).toBe("Time unavailable");
  });

  it("uses the selected regional locale for clock times", () => {
    setLocale("mr-IN");
    const instant = "2026-11-25T09:05:00Z";
    const expected = new Intl.DateTimeFormat("mr-IN", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Kolkata"
    }).format(new Date(instant));

    expect(formatTimeInTimeZone(instant, "Asia/Kolkata")).toBe(expected);
  });
});
