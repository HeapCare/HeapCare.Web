import type { OpdPrescriptionHistoryItem } from "../../api/heapcare";
import { formatDateTimeInTimeZone } from "../../utils/dateTime";

interface PatientPrescriptionHistoryProps {
  items: OpdPrescriptionHistoryItem[];
  totalCount: number;
  loading: boolean;
  loadingMore: boolean;
  error: string;
  canRetry?: boolean;
  onRetry?: () => void;
  onLoadMore: () => void;
  timeZoneId?: string;
}

function formatTimestamp(value: string | null, timeZoneId: string): string {
  return formatDateTimeInTimeZone(value, timeZoneId);
}

function statusLabel(status: string): string {
  return status === "Cancelled" ? "Cancelled prescription" : "Signed prescription";
}

export function PatientPrescriptionHistory({
  items,
  totalCount,
  loading,
  loadingMore,
  error,
  canRetry = false,
  onRetry,
  onLoadMore,
  timeZoneId = "Asia/Kolkata"
}: PatientPrescriptionHistoryProps) {
  const hasMore = items.length < totalCount;

  return (
    <section className="clinical-history-panel patient-prescription-history" aria-labelledby="patient-prescription-history-title" aria-busy={loading || loadingMore}>
      <div className="clinical-history-heading">
        <div>
          <h4 id="patient-prescription-history-title">Prescription history</h4>
          <p className="helper-text">
            Read-only signed prescription snapshots in the currently selected department. A pending pharmacy hand-off is not confirmation of acknowledgement or dispensing.
          </p>
        </div>
        {!loading && totalCount > 0 && (
          <span className="clinical-history-count" role="status" aria-live="polite" aria-atomic="true">Showing {items.length} of {totalCount}</span>
        )}
      </div>

      {loading && items.length === 0 && (
        <p className="inline-status" role="status">Loading authorized prescription history…</p>
      )}
      {error && <p className="inline-error" role="alert">{error}</p>}
      {error && canRetry && items.length === 0 && !loading && onRetry && (
        <div className="clinical-history-more"><button type="button" onClick={onRetry}>Retry prescription history</button></div>
      )}
      {!loading && items.length === 0 && !error && (
        <p className="inline-status">No signed or cancelled prescriptions are recorded for this patient in the selected department.</p>
      )}

      {items.length > 0 && (
        <ol className="clinical-history-list patient-prescription-history-list">
          {items.map(item => {
            const statusClass = item.status.toLowerCase().replace(/[^a-z0-9-]/g, "");
            return (
              <li className="patient-prescription-history-item" key={item.id}>
                <div className="patient-prescription-history-meta">
                  <strong>{statusLabel(item.status)}</strong>
                  <span className={`prescription-status prescription-status-${statusClass}`}>{item.status}</span>
                  <small>
                    {item.status === "Cancelled"
                      ? `Signed ${formatTimestamp(item.signedAtUtc, timeZoneId)} · Cancelled ${formatTimestamp(item.cancelledAtUtc, timeZoneId)}`
                      : `Signed ${formatTimestamp(item.signedAtUtc, timeZoneId)}`}
                  </small>
                  {item.cancellationReason && (
                    <p className="patient-prescription-cancellation-reason">
                      Cancellation reason: {item.cancellationReason}
                    </p>
                  )}
                </div>
                <ul className="prescription-readonly-items">
                  {item.items.map(line => (
                    <li key={line.id}>
                      <strong>{line.medicationDisplayName}</strong>
                      <span>{line.genericName}{line.brandName ? ` · ${line.brandName}` : ""} · {line.strength} · {line.dosageForm}</span>
                      <span>Dose: {line.dose} · Route: {line.route} · Frequency: {line.frequency}</span>
                      <span>Duration: {line.durationDays} day(s) · Quantity: {line.quantity}</span>
                      {line.instructions && <span>Instructions: {line.instructions}</span>}
                    </li>
                  ))}
                </ul>
              </li>
            );
          })}
        </ol>
      )}

      {hasMore && (
        <div className="clinical-history-more">
          <button type="button" onClick={onLoadMore} disabled={loading || loadingMore}>
            {loadingMore ? "Loading older prescriptions…" : `Load older prescriptions (${totalCount - items.length} remaining)`}
          </button>
        </div>
      )}
    </section>
  );
}
