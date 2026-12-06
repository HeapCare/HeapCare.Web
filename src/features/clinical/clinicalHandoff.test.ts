import type { QueueEntry } from "../../api/heapcare";
import { describe, expect, it } from "vitest";
import { resolveClinicalHandoffEntry } from "./clinicalHandoff";

const inProgress: QueueEntry = {
  id: "queue-entry-1", hospitalId: "hospital-1", departmentId: "department-1",
  queueDateLocal: "2026-12-06", tokenNumber: 12, status: "InProgress",
  checkedInAtUtc: "2026-12-06T09:00:00Z", calledAtUtc: "2026-12-06T09:05:00Z",
  startedAtUtc: "2026-12-06T09:10:00Z", completedAtUtc: null
};

describe("resolveClinicalHandoffEntry", () => {
  it("resolves only the exact in-progress queue reference", () => {
    expect(resolveClinicalHandoffEntry([inProgress], inProgress.id)).toBe(inProgress);
  });

  it("allows a visit that moved to Completed to be resumed through its existing clinical route", () => {
    const completed = { ...inProgress, status: "Completed" as const, completedAtUtc: "2026-12-06T09:30:00Z" };
    expect(resolveClinicalHandoffEntry([completed], completed.id)).toBe(completed);
  });

  it("does not match a different, waiting or cancelled entry", () => {
    const waiting = { ...inProgress, id: "queue-entry-2", status: "Waiting" as const };
    const cancelled = { ...inProgress, id: "queue-entry-3", status: "Cancelled" as const };
    expect(resolveClinicalHandoffEntry([waiting, cancelled], inProgress.id)).toBeNull();
    expect(resolveClinicalHandoffEntry([inProgress], "different-entry")).toBeNull();
    expect(resolveClinicalHandoffEntry([inProgress], "  ")).toBeNull();
  });
});
