import type { OpdEncounterHistoryNote } from "../../api/heapcare";
import { formatDateTimeInTimeZone } from "../../utils/dateTime";
import { formatEncounterStatusLabel } from "../../utils/clinicalStatus";

interface HistoricalEncounterNoteProps {
  encounter: OpdEncounterHistoryNote;
  onClose: () => void;
  timeZoneId?: string;
}

function formatTimestamp(value: string | null, timeZoneId: string): string {
  return formatDateTimeInTimeZone(value, timeZoneId);
}

const noteSections = [
  ["Chief complaint", "chiefComplaint"],
  ["History", "history"],
  ["Examination", "examination"],
  ["Assessment", "assessment"],
  ["Plan", "plan"]
] as const;

export function HistoricalEncounterNote({ encounter, onClose, timeZoneId = "Asia/Kolkata" }: HistoricalEncounterNoteProps) {
  const statusLabel = formatEncounterStatusLabel(encounter.status);
  const statusClass = encounter.status.toLowerCase().replace(/[^a-z0-9-]/g, "");

  return (
    <section className="historical-encounter-note" aria-labelledby={`historical-note-title-${encounter.id}`}>
      <header className="historical-encounter-note-heading">
        <div>
          <h4 id={`historical-note-title-${encounter.id}`}>Previous encounter note</h4>
          <span className={`queue-status queue-status-${statusClass}`} aria-label={`Encounter status: ${statusLabel}`}>
            {statusLabel}
          </span>
          <p className="helper-text">
            Read-only clinical record · Started {formatTimestamp(encounter.startedAtUtc, timeZoneId)}
            {encounter.signedAtUtc ? ` · Signed ${formatTimestamp(encounter.signedAtUtc, timeZoneId)}` : ""}
            {encounter.closedAtUtc ? ` · Closed ${formatTimestamp(encounter.closedAtUtc, timeZoneId)}` : ""}
          </p>
        </div>
        <button type="button" className="clinical-secondary" onClick={onClose}>
          Close historical note
        </button>
      </header>

      <dl className="historical-encounter-note-sections">
        {noteSections.map(([label, key]) => {
          const value = encounter[key];
          return (
            <div className="historical-encounter-note-section" key={key}>
              <dt>{label}</dt>
              <dd className="historical-encounter-note-content">
                {value?.trim() ? value : <span className="historical-encounter-note-empty">Not recorded</span>}
              </dd>
            </div>
          );
        })}
      </dl>

      {encounter.amendments.length > 0 && (
        <section className="historical-encounter-amendments" aria-labelledby={`historical-amendments-title-${encounter.id}`}>
          <h5 id={`historical-amendments-title-${encounter.id}`}>Append-only amendments</h5>
          <ol>
            {encounter.amendments.map(amendment => (
              <li key={amendment.id}>
                <div className="historical-encounter-amendment-meta">
                  <strong>{amendment.reason}</strong>
                  <time dateTime={amendment.createdAtUtc}>{formatTimestamp(amendment.createdAtUtc, timeZoneId)}</time>
                </div>
                <p className="historical-encounter-note-content">{amendment.content}</p>
              </li>
            ))}
          </ol>
        </section>
      )}
    </section>
  );
}
