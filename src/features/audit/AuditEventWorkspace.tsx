import { useEffect, useRef, useState } from "react";
import {
  ApiError,
  exportAuditEventsCsv,
  listAuditEvents,
  type AuditEvent,
  type AuditEventQuery
} from "../../api/heapcare";
import "./AuditEventWorkspace.css";

interface Props {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  canRead: boolean;
  isActive: boolean;
}

interface DateRange {
  fromLocal: string;
  toLocal: string;
}

function localDateTimeInput(value: Date): string {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function defaultDateRange(): DateRange {
  const now = new Date();
  return {
    fromLocal: localDateTimeInput(new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)),
    toLocal: localDateTimeInput(now)
  };
}

function toUtc(value: string): string {
  return new Date(value).toISOString();
}

function formatUtc(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time unavailable";
  return new Intl.DateTimeFormat("en-IN", {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "UTC"
  }).format(date) + " UTC";
}

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The audit request could not be completed. Try again.";
}

function buildQuery(
  range: DateRange,
  action: string,
  resourceType: string,
  resourceId: string,
  page: number
): AuditEventQuery {
  return {
    fromUtc: toUtc(range.fromLocal),
    toUtc: toUtc(range.toLocal),
    action: action.trim() || undefined,
    resourceType: resourceType.trim() || undefined,
    resourceId: resourceId.trim() || undefined,
    page,
    pageSize: 50
  };
}

function rangeDuration(range: DateRange): number {
  return new Date(range.toLocal).getTime() - new Date(range.fromLocal).getTime();
}

export function AuditEventWorkspace({
  baseUrl,
  accessToken,
  tenantId,
  canRead,
  isActive
}: Props) {
  const [range, setRange] = useState<DateRange>(defaultDateRange);
  const [action, setAction] = useState("");
  const [resourceType, setResourceType] = useState("");
  const [resourceId, setResourceId] = useState("");
  const [result, setResult] = useState<{ items: AuditEvent[]; page: number; pageSize: number; totalCount: number; totalPages: number } | null>(null);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const requestVersion = useRef(0);

  useEffect(() => {
    requestVersion.current += 1;
    setResult(null);
    setHasLoaded(false);
    setLoading(false);
    setExporting(false);
    setError("");
    setNotice("");
  }, [tenantId, accessToken, canRead]);

  useEffect(() => {
    if (isActive) return;
    requestVersion.current += 1;
    setResult(null);
    setHasLoaded(false);
    setLoading(false);
    setExporting(false);
    setError("");
    setNotice("");
  }, [isActive]);

  useEffect(() => () => {
    requestVersion.current += 1;
  }, []);

  function resetResults() {
    requestVersion.current += 1;
    setResult(null);
    setHasLoaded(false);
    setLoading(false);
    setError("");
    setNotice("");
  }

  function updateRange(field: keyof DateRange, value: string) {
    setRange(current => ({ ...current, [field]: value }));
    resetResults();
  }

  const duration = rangeDuration(range);
  const validRange = Number.isFinite(duration) && duration > 0 && duration <= 90 * 24 * 60 * 60 * 1000;
  const exportRangeValid = Number.isFinite(duration) && duration > 0 && duration <= 31 * 24 * 60 * 60 * 1000;
  const exportAllowed = hasLoaded && !!result && result.totalCount <= 5_000 && exportRangeValid && validRange;

  async function refresh(page = 1) {
    if (!canRead || loading) return;
    if (!range.fromLocal || !range.toLocal) {
      setError("Choose both the start and end date/time.");
      return;
    }
    if (!validRange) {
      setError("Audit searches require a valid UTC range of no more than 90 days.");
      return;
    }

    const version = ++requestVersion.current;
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const query = buildQuery(range, action, resourceType, resourceId, page);
      const response = await listAuditEvents(baseUrl, accessToken, tenantId, query);
      if (version !== requestVersion.current) return;
      setResult(response);
      setHasLoaded(true);
    } catch (cause) {
      if (version !== requestVersion.current) return;
      setResult(null);
      setHasLoaded(false);
      setError(errorMessage(cause));
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }

  async function exportCsv() {
    if (!canRead || !exportAllowed || exporting) return;
    const version = ++requestVersion.current;
    setExporting(true);
    setError("");
    setNotice("");
    try {
      const query = buildQuery(range, action, resourceType, resourceId, 1);
      const blob = await exportAuditEventsCsv(baseUrl, accessToken, tenantId, {
        fromUtc: query.fromUtc,
        toUtc: query.toUtc,
        action: query.action,
        resourceType: query.resourceType,
        resourceId: query.resourceId
      });
      if (version !== requestVersion.current) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "heapcare-audit-events.csv";
      link.style.display = "none";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setNotice("The filtered audit CSV export was prepared.");
    } catch (cause) {
      if (version === requestVersion.current) setError(errorMessage(cause));
    } finally {
      if (version === requestVersion.current) setExporting(false);
    }
  }

  if (!canRead) return null;

  return (
    <section className="section audit-event-workspace" id="audit-events" aria-labelledby="audit-events-title">
      <div className="section-heading">
        <div>
          <label>AUDIT AND COMPLIANCE</label>
          <h2 id="audit-events-title">Tenant audit events</h2>
          <p className="helper-text">
            Read-only security and operational metadata for this tenant. Audit access requires an active tenant-wide audit permission;
            patient records, clinical notes, request bodies and resource identifiers are not displayed.
          </p>
        </div>
      </div>

      <form className="search-panel audit-event-filters" onSubmit={event => { event.preventDefault(); void refresh(1); }}>
        <div>
          <label htmlFor="audit-from">From (local time)</label>
          <input id="audit-from" type="datetime-local" value={range.fromLocal}
            onChange={event => updateRange("fromLocal", event.target.value)} disabled={loading || exporting} required />
        </div>
        <div>
          <label htmlFor="audit-to">To (local time)</label>
          <input id="audit-to" type="datetime-local" value={range.toLocal}
            onChange={event => updateRange("toLocal", event.target.value)} disabled={loading || exporting} required />
        </div>
        <div>
          <label htmlFor="audit-action">Action (optional)</label>
          <input id="audit-action" value={action} maxLength={128}
            onChange={event => { setAction(event.target.value); resetResults(); }}
            placeholder="For example, CreateHospital" disabled={loading || exporting} />
        </div>
        <div>
          <label htmlFor="audit-resource-type">Resource type (optional)</label>
          <input id="audit-resource-type" value={resourceType} maxLength={128}
            onChange={event => { setResourceType(event.target.value); resetResults(); }}
            placeholder="For example, Hospital" disabled={loading || exporting} />
        </div>
        <div>
          <label htmlFor="audit-resource-id">Resource ID (optional)</label>
          <input id="audit-resource-id" value={resourceId} maxLength={36}
            onChange={event => { setResourceId(event.target.value); resetResults(); }}
            placeholder="GUID" disabled={loading || exporting} />
        </div>
        <div className="audit-event-filter-actions">
          <button type="submit" disabled={loading || exporting || !validRange}>
            {loading ? "Loading audit events…" : "Search audit events"}
          </button>
          <button type="button" className="secondary-action" onClick={() => void exportCsv()}
            disabled={!exportAllowed || exporting || loading}>
            {exporting ? "Preparing CSV…" : "Export CSV"}
          </button>
        </div>
      </form>

      <p className="audit-event-guidance" role="note">
        List queries are limited to 90 days. CSV export is limited to 31 days and 5,000 events. Times in the result table are shown in UTC.
      </p>
      {duration > 31 * 24 * 60 * 60 * 1000 && duration <= 90 * 24 * 60 * 60 * 1000 &&
        <p className="inline-status" role="status">The selected range can be searched, but CSV export requires 31 days or less.</p>}
      {result && result.totalCount > 5_000 &&
        <p className="inline-status" role="status">The result contains more than 5,000 events. Narrow the filters before exporting.</p>}
      {error && <p className="inline-error" role="alert">{error}</p>}
      {notice && <p className="registration-success" role="status">{notice}</p>}

      {result && (
        <>
          <p className="result-count" role="status">
            {result.totalCount.toLocaleString("en-IN")} audit events · page {result.page} of {Math.max(result.totalPages, 1)}
          </p>
          {result.items.length === 0
            ? <p className="inline-status" role="status">No audit events match the selected range and filters.</p>
            : <div className="audit-event-table-wrap">
                <table className="audit-event-table">
                  <thead>
                    <tr>
                      <th scope="col">Occurred (UTC)</th>
                      <th scope="col">Actor subject</th>
                      <th scope="col">Action</th>
                      <th scope="col">Resource</th>
                      <th scope="col">Request</th>
                      <th scope="col">Outcome</th>
                      <th scope="col">Correlation ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.items.map(item => (
                      <tr key={item.id}>
                        <td>{formatUtc(item.occurredAtUtc)}</td>
                        <td>{item.actorSubject || "System / unavailable"}</td>
                        <td><strong>{item.action}</strong></td>
                        <td>{item.resourceType}</td>
                        <td>{item.httpMethod}</td>
                        <td><span className={item.outcome.toLowerCase() === "success" ? "audit-event-outcome-success" : "audit-event-outcome"}>{item.outcome} · {item.statusCode}</span></td>
                        <td><code>{item.correlationId}</code></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>}
          {result.totalPages > 1 && (
            <div className="pagination">
              <button type="button" onClick={() => void refresh(result.page - 1)} disabled={loading || result.page <= 1}>Previous</button>
              <span>Page {result.page} of {result.totalPages}</span>
              <button type="button" onClick={() => void refresh(result.page + 1)} disabled={loading || result.page >= result.totalPages}>Next</button>
            </div>
          )}
        </>
      )}
      {!hasLoaded && !loading && !error &&
        <p className="inline-status" role="status">Choose a date range and load audit events for the selected tenant.</p>}
    </section>
  );
}
