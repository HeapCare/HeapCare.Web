import type { QueueEntry } from "../../api/heapcare";

export type OpenQueueStatus = "Waiting" | "Called" | "InProgress";

export interface OverviewClinicalTask {
  id: string;
  tokenNumber: number;
  nextStep: string;
}

const CLINICAL_NEXT_STEP = "Open the Clinical worklist to continue this visit. Confirm patient identity before reviewing chart details.";

/** Creates a status-only hand-off for in-progress visits; no patient or encounter data is copied. */
export function getOverviewClinicalTasks(
  entries: readonly QueueEntry[],
  maximum = 5
): OverviewClinicalTask[] {
  const limit = Number.isFinite(maximum) ? Math.max(0, Math.floor(maximum)) : 5;
  return entries
    .filter(entry => entry.status === "InProgress")
    .slice()
    .sort((left, right) => Date.parse(left.checkedInAtUtc) - Date.parse(right.checkedInAtUtc))
    .slice(0, limit)
    .map(entry => ({
      id: entry.id,
      tokenNumber: entry.tokenNumber,
      nextStep: CLINICAL_NEXT_STEP
    }));
}

export interface OverviewQueueTask {
  id: string;
  tokenNumber: number;
  status: OpenQueueStatus;
  nextStep: string;
}

const NEXT_STEP: Record<OpenQueueStatus, string> = {
  Waiting: "Ready to be called from the arrival queue.",
  Called: "Called; continue the queue hand-off or return the entry to Waiting when appropriate.",
  InProgress: "In progress; complete the queue entry when the operational hand-off is finished."
};

function isOpenQueueStatus(status: string): status is OpenQueueStatus {
  return status === "Waiting" || status === "Called" || status === "InProgress";
}

/**
 * Builds a small, read-only task view from the first page already returned by
 * the scoped queue API. No patient or provider identity is copied into the
 * view model, and a queue state is never inferred from a metric.
 */
export function getOverviewQueueTasks(
  entries: readonly QueueEntry[],
  maximum = 5
): OverviewQueueTask[] {
  const limit = Number.isFinite(maximum) ? Math.max(0, Math.floor(maximum)) : 5;
  return entries
    .filter((entry): entry is QueueEntry & { status: OpenQueueStatus } => isOpenQueueStatus(entry.status))
    .slice()
    .sort((left, right) => Date.parse(left.checkedInAtUtc) - Date.parse(right.checkedInAtUtc))
    .slice(0, limit)
    .map(entry => ({
      id: entry.id,
      tokenNumber: entry.tokenNumber,
      status: entry.status,
      nextStep: NEXT_STEP[entry.status]
    }));
}
