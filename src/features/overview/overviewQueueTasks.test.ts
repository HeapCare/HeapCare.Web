import { describe, expect, it } from "vitest";
import type { QueueEntry } from "../../api/heapcare";
import { getOverviewClinicalTasks, getOverviewQueueTasks } from "./overviewQueueTasks";

function entry(id: string, tokenNumber: number, status: QueueEntry["status"], checkedInAtUtc: string): QueueEntry {
  return {
    id, hospitalId: "hospital-1", departmentId: "department-1", queueDateLocal: "2026-12-06",
    tokenNumber, status, checkedInAtUtc, calledAtUtc: null, startedAtUtc: null, completedAtUtc: null
  };
}

describe("getOverviewClinicalTasks", () => {
  it("includes only in-progress visits, sorts oldest first and returns no identity or encounter fields", () => {
    const tasks = getOverviewClinicalTasks([
      entry("later", 42, "InProgress", "2026-12-06T08:10:00Z"),
      entry("waiting", 43, "Waiting", "2026-12-06T07:45:00Z"),
      entry("earlier", 41, "InProgress", "2026-12-06T08:00:00Z"),
      entry("completed", 44, "Completed", "2026-12-06T07:30:00Z"),
      entry("no-show", 45, "NoShow", "2026-12-06T07:35:00Z")
    ]);
    expect(tasks.map(task => [task.id, task.tokenNumber])).toEqual([
      ["earlier", 41],
      ["later", 42]
    ]);
    expect(tasks[0].nextStep).toContain("Confirm patient identity");
    expect(Object.keys(tasks[0]).sort()).toEqual(["id", "nextStep", "tokenNumber"]);
  });

  it("limits the clinical hand-off list and returns an empty list when no visits are in progress", () => {
    const entries = Array.from({ length: 7 }, (_, index) =>
      entry(`clinical-${index}`, index + 1, "InProgress", `2026-12-06T08:${String(index).padStart(2,"0")}:00Z`)
    );
    expect(getOverviewClinicalTasks(entries)).toHaveLength(5);
    expect(getOverviewClinicalTasks(entries, 2).map(task => task.tokenNumber)).toEqual([1, 2]);
    expect(getOverviewClinicalTasks(entries, 0)).toEqual([]);
    expect(getOverviewClinicalTasks([entry("waiting", 9, "Waiting", "2026-12-06T08:00:00Z")])).toEqual([]);
  });
});

describe("getOverviewQueueTasks", () => {
  it("keeps actionable queue states, sorts oldest first and gives a truthful next step", () => {
    const tasks = getOverviewQueueTasks([
      entry("in-progress", 3, "InProgress", "2026-12-06T08:10:00Z"),
      entry("completed", 1, "Completed", "2026-12-06T08:00:00Z"),
      entry("waiting", 2, "Waiting", "2026-12-06T07:55:00Z"),
      entry("called", 4, "Called", "2026-12-06T08:05:00Z"),
      entry("cancelled", 5, "Cancelled", "2026-12-06T08:12:00Z"),
      entry("no-show", 6, "NoShow", "2026-12-06T08:14:00Z")
    ]);

    expect(tasks.map(task => [task.id, task.tokenNumber, task.status])).toEqual([
      ["waiting", 2, "Waiting"],
      ["called", 4, "Called"],
      ["in-progress", 3, "InProgress"]
    ]);
    expect(tasks[0].nextStep).toBe("Ready to be called from the arrival queue.");
    expect(tasks[1].nextStep).toContain("continue the queue hand-off");
    expect(tasks[2].nextStep).toContain("complete the queue entry");
  });

  it("limits the number of visible tasks and handles a zero limit", () => {
    const entries = Array.from({ length: 7 }, (_, index) =>
      entry(`queue-${index}`, index + 1, "Waiting", `2026-12-06T08:${String(index).padStart(2,"0")}:00Z`)
    );
    expect(getOverviewQueueTasks(entries)).toHaveLength(5);
    expect(getOverviewQueueTasks(entries, 2).map(task => task.tokenNumber)).toEqual([1, 2]);
    expect(getOverviewQueueTasks(entries, 0)).toEqual([]);
  });

  it("does not manufacture tasks for an empty or entirely closed queue", () => {
    expect(getOverviewQueueTasks([])).toEqual([]);
    expect(getOverviewQueueTasks([
      entry("completed", 1, "Completed", "2026-12-06T08:00:00Z"),
      entry("no-show", 2, "NoShow", "2026-12-06T08:05:00Z")
    ])).toEqual([]);
  });
});
