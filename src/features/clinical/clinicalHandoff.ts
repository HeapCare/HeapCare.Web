import type { QueueEntry } from "../../api/heapcare";

/**
 * Resolves an ephemeral My work hand-off against the current scoped queue page.
 * Patient/encounter identity is deliberately not added to the hand-off model.
 */
export function resolveClinicalHandoffEntry(
  entries: readonly QueueEntry[],
  queueEntryId: string
): QueueEntry | null {
  if (!queueEntryId.trim()) return null;
  return entries.find(entry =>
    entry.id === queueEntryId && (entry.status === "InProgress" || entry.status === "Completed")
  ) ?? null;
}
