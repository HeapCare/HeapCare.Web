import type { OpdEncounterHistoryItem } from "../../api/heapcare";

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
}

function formatVisitTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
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
  onViewNote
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
                  <strong>{formatVisitTime(item.startedAtUtc)}</strong>
                  <span>{item.departmentName}</span>
                  {item.signedAtUtc && <small>Signed {formatVisitTime(item.signedAtUtc)}</small>}
                  {item.closedAtUtc && <small>Closed {formatVisitTime(item.closedAtUtc)}</small>}
                </div>
                <div className="clinical-history-item-meta">
                  <span className={`queue-status queue-status-${statusClass}`}>{item.status}</span>
                  {item.hasAmendments && <span className="clinical-history-amendment">Amended</span>}
                  {canViewNotes && item.id !== currentEncounterId && (item.status === "Signed" || item.status === "Closed") && (
                    <button
                      type="button"
                      className="clinical-history-view-note"
                      aria-label={`View signed note from ${formatVisitTime(item.startedAtUtc)}`}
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
