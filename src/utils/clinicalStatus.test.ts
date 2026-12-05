import { describe, expect, it } from "vitest";
import { formatEncounterStatusLabel } from "./clinicalStatus";

describe("formatEncounterStatusLabel", () => {
  it.each([
    ["InProgress", "In progress"],
    ["in_progress", "In progress"],
    ["Signed", "Signed"],
    ["Closed", "Closed"],
    ["Cancelled", "Cancelled"],
    ["AwaitingReview", "Awaiting Review"],
    ["needs-review", "Needs review"],
    ["", "Not recorded"],
    [null, "Not recorded"],
    [undefined, "Not recorded"]
  ])("formats %s as %s", (status, expected) => {
    expect(formatEncounterStatusLabel(status)).toBe(expected);
  });
});
