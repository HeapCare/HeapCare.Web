import type { OpdEncounterHistoryNote } from "../../api/heapcare";

interface HistoricalEncounterNoteProps {
  encounter: OpdEncounterHistoryNote;
  onClose: () => void;
}

function formatTimestamp(value: string | null): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
}

const noteSections = [
  ["Chief complaint", "chiefComplaint"],
  ["History", "history"],
  ["Examination", "examination"],
  ["Assessment", "assessment"],
  ["Plan", "plan"]
] as const;

export function HistoricalEncounterNote({ encounter, onClose }: HistoricalEncounterNoteProps) {
  return (
    <section className="historical-encounter-note" aria-labelledby={`historical-note-title-${encounter.id}`}>
      <header className="historical-encounter-note-heading">
        <div>
          <h4 id={`historical-note-title-${encounter.id}`}>Previous signed encounter note</h4>
          <p className="helper-text">
            Read-only clinical record · Started {formatTimestamp(encounter.startedAtUtc)}
            {encounter.signedAtUtc ? ` · Signed ${formatTimestamp(encounter.signedAtUtc)}` : ""}
            {encounter.closedAtUtc ? ` · Closed ${formatTimestamp(encounter.closedAtUtc)}` : ""}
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
                  <time dateTime={amendment.createdAtUtc}>{formatTimestamp(amendment.createdAtUtc)}</time>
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
