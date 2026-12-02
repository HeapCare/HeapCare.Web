import { useEffect, useState } from "react";
import {
  ApiError,
  approveInpatientAdmissionRequest,
  listInpatientAdmissionRequests,
  listInpatientBedBoard,
  rejectInpatientAdmissionRequest,
  type Department,
  type InpatientAdmissionRequest,
  type InpatientBedBoardPage
} from "../../api/heapcare";

interface InpatientAdmissionDeskProps {
  baseUrl: string;
  accessToken: string;
  tenantId: string;
  hospitalId: string;
  departments: Department[];
  permissions: string[];
}

type StatusFilter = "" | "Pending" | "Approved" | "Rejected" | "Cancelled";

function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "The admission requests could not be loaded. Try again.";
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Date unavailable" : date.toLocaleString();
}

export function InpatientAdmissionDesk({
  baseUrl,
  accessToken,
  tenantId,
  hospitalId,
  departments,
  permissions
}: InpatientAdmissionDeskProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("Pending");
  const [requests, setRequests] = useState<InpatientAdmissionRequest[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [decisionReasons, setDecisionReasons] = useState<Record<string, string>>({});
  const [actingId, setActingId] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [bedBoardPage, setBedBoardPage] = useState(1);
  const [bedBoard, setBedBoard] = useState<InpatientBedBoardPage | null>(null);
  const [bedBoardLoading, setBedBoardLoading] = useState(false);
  const [bedBoardError, setBedBoardError] = useState("");
  const [bedBoardRefreshVersion, setBedBoardRefreshVersion] = useState(0);
  const canReview = permissions.includes("inpatient.admission.approve");
  const canReadBedBoard = permissions.includes("inpatient.read");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    listInpatientAdmissionRequests(
      baseUrl,
      accessToken,
      tenantId,
      hospitalId,
      statusFilter || undefined,
      1,
      50
    ).then(page => {
      if (!active) return;
      setRequests(page.items);
      setTotalCount(page.totalCount);
    }).catch(loadError => {
      if (active) {
        setRequests([]);
        setTotalCount(0);
        setError(errorMessage(loadError));
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [baseUrl, accessToken, tenantId, hospitalId, statusFilter, refreshVersion]);

  useEffect(() => {
    if (!canReadBedBoard) {
      setBedBoard(null);
      setBedBoardError("");
      setBedBoardLoading(false);
      return;
    }

    let active = true;
    setBedBoard(null);
    setBedBoardLoading(true);
    setBedBoardError("");
    listInpatientBedBoard(
      baseUrl,
      accessToken,
      tenantId,
      hospitalId,
      bedBoardPage,
      100
    ).then(page => {
      if (active) setBedBoard(page);
    }).catch(loadError => {
      if (!active) return;
      setBedBoard(null);
      setBedBoardError(errorMessage(loadError));
    }).finally(() => {
      if (active) setBedBoardLoading(false);
    });

    return () => { active = false; };
  }, [
    baseUrl,
    accessToken,
    tenantId,
    hospitalId,
    canReadBedBoard,
    bedBoardPage,
    bedBoardRefreshVersion
  ]);

  async function decide(request: InpatientAdmissionRequest, decision: "approve" | "reject") {
    const reason = (decisionReasons[request.id] ?? "").trim();
    if (!canReview || request.status !== "Pending" || !reason || actingId) return;
    setActingId(request.id);
    setActionError("");
    setNotice("");
    try {
      const updated = decision === "approve"
        ? await approveInpatientAdmissionRequest(baseUrl, accessToken, tenantId, hospitalId, request.id, { reason })
        : await rejectInpatientAdmissionRequest(baseUrl, accessToken, tenantId, hospitalId, request.id, { reason });
      setRequests(current => current.map(item => item.id === updated.id ? updated : item));
      setDecisionReasons(current => ({ ...current, [request.id]: "" }));
      setNotice(decision === "approve"
        ? "Admission approved and one inpatient episode created. Bed placement is still a separate step."
        : "Admission request rejected. The decision reason has been recorded.");
    } catch (decisionError) {
      setActionError(errorMessage(decisionError));
    } finally {
      setActingId("");
    }
  }

  return (
    <section className="section inpatient-section" id="admissions">
      <div className="section-heading">
        <div>
          <label>INPATIENT OPERATIONS</label>
          <h2>Admission requests</h2>
          <p className="helper-text">Review requests linked to signed OPD encounters. Approval creates an inpatient episode only; bed availability, placement and transfer remain separate governed actions.</p>
        </div>
      </div>
      {canReadBedBoard && (
        <div className="search-panel ipd-bed-board" role="region" aria-labelledby="ipd-bed-board-heading">
          <div className="section-heading">
            <div>
              <h3 id="ipd-bed-board-heading">Bed occupancy</h3>
              <p className="helper-text">Occupancy reflects unended inpatient bed-placement records. No patient or admission identity is shown.</p>
            </div>
            <div className="registration-actions">
              <button
                type="button"
                onClick={() => setBedBoardRefreshVersion(value => value + 1)}
                disabled={bedBoardLoading}
              >
                Refresh bed board
              </button>
            </div>
          </div>
          <p className="helper-text">An unoccupied active bed is not necessarily cleaned, reserved, available or clinically ready. Inactive beds remain visible so an existing placement is not hidden.</p>
          {bedBoardError && <p className="inline-error" role="alert">{bedBoardError}</p>}
          {bedBoardLoading && <p className="inline-status" role="status">Loading bed occupancy…</p>}
          {!bedBoardLoading && !bedBoardError && bedBoard && (
            <>
              <p className="helper-text">{bedBoard.totalCount} bed{bedBoard.totalCount === 1 ? "" : "s"} in this authorized view.</p>
              {bedBoard.items.length === 0 && <p className="inline-status">No beds are recorded in this inpatient scope.</p>}
              {bedBoard.items.map(item => {
                const status = !item.isActive
                  ? item.isOccupied ? "Inactive — occupied by active IPD placement" : "Inactive"
                  : item.isOccupied
                    ? "Occupied by active IPD placement"
                    : "Unoccupied — no active IPD placement";
                return (
                  <article className="amendment-item admission-request-row" key={item.bedId}>
                    <div className="encounter-heading">
                      <div>
                        <strong>{item.bedNumber}</strong>
                        <p className="helper-text">{item.departmentName} · {item.wardName} · {item.roomName}</p>
                      </div>
                      <span className="queue-status">{status}</span>
                    </div>
                  </article>
                );
              })}
              {bedBoard.totalPages > 1 && (
                <div className="registration-actions">
                  <button
                    type="button"
                    onClick={() => setBedBoardPage(value => Math.max(1, value - 1))}
                    disabled={bedBoardLoading || bedBoard.page <= 1}
                  >
                    Previous beds
                  </button>
                  <span className="helper-text">Page {bedBoard.page} of {bedBoard.totalPages}</span>
                  <button
                    type="button"
                    onClick={() => setBedBoardPage(value => Math.min(bedBoard.totalPages, value + 1))}
                    disabled={bedBoardLoading || bedBoard.page >= bedBoard.totalPages}
                  >
                    Next beds
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}
      <div className="search-panel">
        <div className="appointment-grid">
          <div>
            <label htmlFor="ipd-request-status">Request status</label>
            <select id="ipd-request-status" value={statusFilter} onChange={event => setStatusFilter(event.target.value as StatusFilter)}>
              <option value="Pending">Pending</option>
              <option value="Approved">Approved</option>
              <option value="Rejected">Rejected</option>
              <option value="Cancelled">Cancelled</option>
              <option value="">All statuses</option>
            </select>
          </div>
          <div className="registration-actions">
            <button type="button" onClick={() => setRefreshVersion(value => value + 1)} disabled={loading || !!actingId}>Refresh requests</button>
          </div>
        </div>
        <p className="helper-text">{totalCount} request{totalCount === 1 ? "" : "s"} in this authorized view. Patient identity is not included in this request list.</p>
        {error && <p className="inline-error" role="alert">{error}</p>}
        {actionError && <p className="inline-error" role="alert">{actionError}</p>}
        {notice && <p className="registration-success" role="status">{notice}</p>}
        {loading && <p className="inline-status" role="status">Loading admission requests…</p>}
        {!loading && !error && requests.length === 0 && <p className="inline-status">No admission requests match this filter.</p>}
        {!loading && !error && requests.map(request => {
          const sourceDepartment = departments.find(item => item.id === request.sourceDepartmentId);
          const requestedDepartment = request.requestedDepartmentId
            ? departments.find(item => item.id === request.requestedDepartmentId)
            : undefined;
          const reason = decisionReasons[request.id] ?? "";
          const isActing = actingId === request.id;
          return (
            <article className="amendment-item admission-request-row" key={request.id}>
              <div className="encounter-heading">
                <div>
                  <strong>Request {request.id.slice(0, 8).toUpperCase()}</strong>
                  <p className="helper-text">Patient identity is not disclosed in this request list · Submitted {formatDate(request.requestedAtUtc)}</p>
                </div>
                <span className={"queue-status queue-status-" + request.status.toLowerCase()}>{request.status}</span>
              </div>
              <p><strong>From:</strong> {sourceDepartment?.name ?? "Department not available"}</p>
              <p><strong>Intended service:</strong> {requestedDepartment?.name ?? (request.requestedDepartmentId ? "Department not available" : "Not specified")}</p>
              <p><strong>Admission reason:</strong> {request.reason}</p>
              {request.status === "Approved" && request.admissionId && (
                <p className="inline-status">Inpatient episode {request.admissionId.slice(0, 8).toUpperCase()} created. No bed is assigned by this approval.</p>
              )}
              {request.status === "Rejected" && request.rejectionReason && <p className="inline-status">Decision reason: {request.rejectionReason}</p>}
              {canReview && request.status === "Pending" && (
                <details className="admission-decision">
                  <summary>Review decision</summary>
                  <label htmlFor={"ipd-decision-reason-" + request.id}>Decision reason (required)</label>
                  <textarea
                    id={"ipd-decision-reason-" + request.id}
                    rows={2}
                    maxLength={500}
                    value={reason}
                    onChange={event => setDecisionReasons(current => ({ ...current, [request.id]: event.target.value }))}
                    disabled={isActing}
                  />
                  <div className="registration-actions">
                    <button type="button" onClick={() => decide(request, "approve")} disabled={isActing || !reason.trim()}>
                      {isActing ? "Saving decision…" : "Approve admission"}
                    </button>
                    <button type="button" className="queue-action-danger" onClick={() => decide(request, "reject")} disabled={isActing || !reason.trim()}>
                      Reject request
                    </button>
                  </div>
                </details>
              )}
              {!canReview && request.status === "Pending" && <p className="inline-status">Read-only view. An authorized admission coordinator must record the decision.</p>}
            </article>
          );
        })}
      </div>
    </section>
  );
}
