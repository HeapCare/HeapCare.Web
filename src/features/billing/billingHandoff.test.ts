import type { QueueEntry } from "../../api/heapcare";
import { describe, expect, it } from "vitest";
import { resolveBillingHandoffEntry, type BillingHandoffTarget } from "./billingHandoff";

const target: BillingHandoffTarget = {
  tokenNumber: 17,
  checkedInAtUtc: "2026-11-30T04:00:00Z",
  departmentId: "department-a",
  businessDate: "2026-11-30"
};

const visit: QueueEntry = {
  id: "queue-visit-1", hospitalId: "hospital-1", departmentId: "department-a",
  queueDateLocal: "2026-11-30", tokenNumber: 17, status: "Completed",
  checkedInAtUtc: "2026-11-30T04:00:00.000Z", calledAtUtc: null,
  startedAtUtc: "2026-11-30T04:05:00Z", completedAtUtc: "2026-11-30T04:30:00Z"
};

describe("resolveBillingHandoffEntry", () => {
  it("resolves a unique visit by token, check-in instant and selected scope", () => {
    expect(resolveBillingHandoffEntry([visit], target)).toBe(visit);
  });

  it("rejects a visit from a different department, date or token", () => {
    expect(resolveBillingHandoffEntry([{ ...visit, departmentId: "department-b" },], target)).toBeNull();
    expect(resolveBillingHandoffEntry([{ ...visit, queueDateLocal: "2026-12-01" },], target)).toBeNull();
    expect(resolveBillingHandoffEntry([{ ...visit, tokenNumber: 18 },], target)).toBeNull();
  });

  it("rejects non-billable states", () => {
    expect(resolveBillingHandoffEntry([{ ...visit, status: "Waiting" },], target)).toBeNull();
    expect(resolveBillingHandoffEntry([{ ...visit, status: "Cancelled" },], target)).toBeNull();
  });

  it("rejects zero, invalid or ambiguous matches instead of guessing", () => {
    expect(resolveBillingHandoffEntry([], target)).toBeNull();
    expect(resolveBillingHandoffEntry([visit, { ...visit, id: "queue-visit-2" }], target)).toBeNull();
    expect(resolveBillingHandoffEntry([visit], { ...target, checkedInAtUtc: "invalid" })).toBeNull();
  });
});
