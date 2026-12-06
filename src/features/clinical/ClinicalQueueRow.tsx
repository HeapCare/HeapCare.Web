import type { QueueEntry } from "../../api/heapcare";
import { formatTimeInTimeZone } from "../../utils/dateTime";

interface ClinicalQueueRowProps {
  entry: QueueEntry;
  opening?: boolean;
  disabled?: boolean;
  isHandoffTarget?: boolean;
  onOpen: (entry: QueueEntry) => void;
  timeZoneId?: string;
}

export function ClinicalQueueRow({
  entry,
  opening = false,
  disabled = false,
  isHandoffTarget = false,
  onOpen,
  timeZoneId = "Asia/Kolkata"
}: ClinicalQueueRowProps) {
  const token = String(entry.tokenNumber).padStart(2, "0");
  const description = entry.status === "InProgress"
    ? "Consultation in progress"
    : "Queue completed";
  const actionLabel = entry.status === "InProgress"
    ? `Open encounter for queue token ${entry.tokenNumber}`
    : `Resume encounter for queue token ${entry.tokenNumber}`;

  return (
    <article
      id={isHandoffTarget ? "clinical-handoff-target" : undefined}
      className={isHandoffTarget ? "clinical-queue-row clinical-queue-row-handoff" : "clinical-queue-row"}
      aria-current={isHandoffTarget ? "true" : undefined}
      aria-label={`Clinical queue token ${entry.tokenNumber}`}
    >
      <div>
        <strong>Token #{token}</strong>
        <small>
          {description} · {entry.startedAtUtc
            ? formatTimeInTimeZone(entry.startedAtUtc, timeZoneId)
            : "Start time unavailable"}
        </small>
        {isHandoffTarget && <span className="clinical-handoff-indicator">Selected from My work</span>}
      </div>
      <span
        className={`queue-status queue-status-${entry.status.toLowerCase()}`}
        role="status"
        aria-label={`Clinical queue status: ${entry.status}`}
      >
        {entry.status}
      </span>
      <button
        type="button"
        aria-label={actionLabel}
        onClick={() => onOpen(entry)}
        disabled={disabled || opening}
      >
        {opening ? "Opening…" : entry.status === "InProgress" ? "Open / start encounter" : "Resume encounter"}
      </button>
    </article>
  );
}
