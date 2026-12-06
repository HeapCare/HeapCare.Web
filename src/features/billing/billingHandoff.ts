import type { QueueEntry } from "../../api/heapcare";

/**
 * The My work pending-invoice API intentionally exposes only operational token
 * metadata. Resolve that metadata against the user's current, authorized Billing
 * queue page; never persist or navigate with the opaque queue-entry reference.
 */
export interface BillingHandoffTarget {
  tokenNumber: number;
  checkedInAtUtc: string;
  departmentId: string;
  businessDate: string;
}

export function resolveBillingHandoffEntry(
  entries: readonly QueueEntry[],
  target: BillingHandoffTarget
): QueueEntry | null {
  const targetTimestamp = Date.parse(target.checkedInAtUtc);
  if (!Number.isFinite(targetTimestamp) || !target.departmentId || !target.businessDate) return null;

  const matches = entries.filter(entry =>
    entry.tokenNumber === target.tokenNumber &&
    typeof entry.checkedInAtUtc === "string" &&
    Date.parse(entry.checkedInAtUtc) === targetTimestamp &&
    entry.departmentId === target.departmentId &&
    entry.queueDateLocal === target.businessDate &&
    (entry.status === "InProgress" || entry.status === "Completed")
  );

  // Refuse ambiguous matches; the operator can select the correct visit manually.
  return matches.length === 1 ? matches[0] : null;
}
