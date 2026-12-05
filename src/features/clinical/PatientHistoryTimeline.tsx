import type { OpdEncounterHistoryItem } from "../../api/heapcare";
import { formatDateTimeInTimeZone } from "../../utils/dateTime";
import { formatEncounterStatusLabel } from "../../utils/clinicalStatus";

interface PatientHistoryTimelineProps {
  items: OpdEncounterHistoryItem[];
  totalCount: number;
  loading: boolean;
  loadingMore: boolean;
  error: string;
  canRetry?: boolean;
  onRetry?: () => void;
  onLoadMore: () => void;
  canViewNotes?: boolean;
  openingNoteId?: string | null;
  currentEncounterId?: string | null;
  onViewNote?: (item: OpdEncounterHistoryItem) => void;
  timeZoneId?: string;
}

function formatEncounterStatusLabel(status: string): string {
  const key = status.replace(/[\s_-]/g, "").toLowerCase();
  const known: Record<string, string> = {
    inprogress: "In progress",
    signed: "Signed",
    closed: "Closed",
    cancelled: "Cancelled"
  };
  if (known[key]) return known[key];

  const readable = status
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return readable ? readable.charAt(0).toUpperCase() + readable.slice(1) : "Not recorded";
}

function formatVisitTime(value: string, timeZoneId: string): string {
  return formatDateTimeInTimeZone(value, timeZoneId);
}

export function PatientHistoryTimeline({
  items,
  totalCount,
  loading,
  loadingMore,
  error,
  canRetry = false,
  onRetry,
  onLoadMore,
  canViewNotes = false,
  openingNoteId = null,
  currentEncounterId = null,
  onViewNote,
  timeZoneId = "Asia/Kolkata"
}: PatientHistoryTimelineProps) {
  const hasMore = items.length < totalCount;

  return (
    <section className="clinical-history-panel" aria-labelledby="clinical-history-title">
      <div className="clinical-history-heading">
        <div>
          <h4 id="clinical-history-title">OPD visit history</h4>
          <p className="helper-text">
            Read-only visit summaries in the currently selected department. Clinical note content is not shown here.
          </p>
        </div>
        {!loading && totalCount > 0 && (
          <span className="clinical-history-count">
            Showing {items.length} of {totalCount}
          </span>
        )}
      </div>

      {loading && items.length === 0 && (
        <p className="inline-status" role="status">Loading authorized visit history…</p>
      )}

      {error && <p className="inline-error" role="alert">{error}</p>}
      {error && canRetry && items.length === 0 && !loading && onRetry && (
        <div className="clinical-history-more"><button type="button" onClick={onRetry}>Retry visit history</button></div>
      )}

      {!loading && items.length === 0 && !error && (
        <p className="inline-status">No OPD visits are recorded for this patient in the selected department.</p>
      )}

      {items.length > 0 && (
        <ol className="clinical-history-list">
          {items.map(item => {
            const statusClass = item.status.toLowerCase().replace(/[^a-z0-9-]/g, "");
            return (
              <li className="clinical-history-item" key={item.id}>
                <div className="clinical-history-item-main">
                  <strong>{formatVisitTime(item.startedAtUtc, timeZoneId)}</strong>
                  <span>{item.departmentName}</span>
                  {item.signedAtUtc && <small>Signed {formatVisitTime(item.signedAtUtc, timeZoneId)}</small>}
                  {item.closedAtUtc && <small>Closed {formatVisitTime(item.closedAtUtc, timeZoneId)}</small>}
                </div>
                <div className="clinical-history-item-meta">
                  <span className={`queue-status queue-status-${statusClass}`}>{formatEncounterStatusLabel(item.status)}</span>
                  {item.hasAmendments && <span className="clinical-history-amendment">Amended</span>}
                  {canViewNotes && item.id !== currentEncounterId && (item.status === "Signed" || item.status === "Closed") && (
                    <button
                      type="button"
                      className="clinical-history-view-note"
                      aria-label={`View signed note from ${formatVisitTime(item.startedAtUtc, timeZoneId)}`}
                      disabled={openingNoteId === item.id}
                      onClick={() => onViewNote?.(item)}
                    >
                      {openingNoteId === item.id ? "Loading note…" : "View signed note"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {hasMore && (
        <div className="clinical-history-more">
          <button type="button" onClick={onLoadMore} disabled={loading || loadingMore}>
            {loadingMore ? "Loading older visits…" : `Load older visits (${totalCount - items.length} remaining)`}
          </button>
        </div>
      )}
    </section>
  );
}
